#!/usr/bin/env node
/**
 * GBrain Clipper Server - 异步任务版
 * 接收收录请求，立即返回任务ID，后台异步处理
 */

const http = require('http');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { getLogger } = require('./logger');

const PORT = 9876;
const VERSION = '2.1.2'; // 服务端版本号
const MAX_CONCURRENT = 3; // 最大并发任务数

// 初始化日志
const log = getLogger({
  level: process.env.LOG_LEVEL || 'info',
  logDir: path.join(os.homedir(), 'Library/Logs/gbrain-clipper')
});

// 任务队列
const taskQueue = [];
const runningTasks = new Map();
let taskIdCounter = 0;

// ============================================
// 异步任务处理器
// ============================================
async function processTask(task) {
  const { id, data } = task;
  runningTasks.set(id, { ...task, status: 'running', startedAt: Date.now() });

  try {
    log.info( `开始处理任务 ${id}`, { type: data.type, url: data.url });

    switch (data.type) {
      case 'page':
      case 'selection':
        await processPageTask(task);
        break;
      case 'image':
      case 'video':
      case 'audio':
        await processMediaTask(task);
        break;
      default:
        await processPageTask(task);
    }

    runningTasks.set(id, { ...task, status: 'completed', completedAt: Date.now() });
    log.info( `任务 ${id} 完成`, { type: data.type });

    // 发送系统通知（如果配置了）
    sendNotification('✅ 收录完成', `${data.title || data.url} 已成功保存到 GBrain`);

  } catch (err) {
    runningTasks.set(id, { ...task, status: 'failed', error: err.message, failedAt: Date.now() });
    log.error( `任务 ${id} 失败`, { error: err.message, stack: err.stack });
    sendNotification('❌ 收录失败', err.message);
  }

  // 清理旧任务
  cleanupOldTasks();
  // 处理下一个任务
  processNextTask();
}

async function processPageTask(task) {
  const { data } = task;
  
  // 先抓取页面内容（优先使用 Camofox，支持 JS 渲染）
  let pageContent;
  try {
    const { fetchPageWithCamofox } = await import('./camofox-fetcher.mjs');
    pageContent = await fetchPageWithCamofox(data.url, { waitFor: 3000 });
    log.info(`任务 ${task.id}: 使用 Camofox 抓取成功`);
  } catch (err) {
    log.warn(`任务 ${task.id}: Camofox 抓取失败，降级到普通抓取`, { error: err.message });
    const { fetchPageContent } = await import('./fetcher.mjs');
    pageContent = await fetchPageContent(data.url);
  }
  
  // 自动标签生成（如果用户未提供）
  let tags = data.tags || [];
  if (tags.length === 0) {
    log.info(`任务 ${task.id}: 未提供标签，尝试自动生成...`);
    try {
      const { inferTagsFromUrl } = await import('./auto-tagger.mjs');
      const inferredTags = inferTagsFromUrl(data.url, data.title);
      if (inferredTags.length > 0) {
        tags = inferredTags;
        log.info(`任务 ${task.id}: 自动推断标签: ${tags.join(', ')}`);
      }
    } catch (err) {
      log.warn(`任务 ${task.id}: 标签推断失败`, { error: err.message });
    }
  }
  
  // 构建 markdown 内容
  const content = `# ${data.title}

${pageContent}

---

来源: ${data.sourceUrl || data.url}
收录时间: ${new Date().toISOString()}
${tags.length > 0 ? `标签: ${tags.join(', ')}` : ''}
`;

  // 使用 --content 参数
  const args = ['put', generateSlug(data.title), '--content', content];

  await runGBrain(args, task.id);
}

async function processMediaTask(task) {
  const { data } = task;

  // 1. 先下载媒体文件到临时目录
  const tempDir = path.join(os.tmpdir(), 'gbrain-media');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const url = new URL(data.url);
  const ext = path.extname(url.pathname) || '.bin';
  const filename = `media-${task.id}${ext}`;
  const tempPath = path.join(tempDir, filename);

  log.info( `下载媒体文件`, { url: data.url, tempPath });
  await downloadFile(data.url, tempPath);

  // 2. 使用 gbrain files upload-raw 上传
  const pageSlug = generateSlug(data.title || 'untitled');
  const args = ['files', 'upload-raw', tempPath, '--page', pageSlug];

  if (data.type === 'image') args.push('--type', 'image');
  else if (data.type === 'video') args.push('--type', 'video');
  else if (data.type === 'audio') args.push('--type', 'audio');

  const result = await runGBrain(args, task.id, true);

  // 3. 同时创建页面记录（包含媒体元数据）
  const metadataContent = generateMediaMarkdown(data, result);
  const mediaPageSlug = generateSlug(data.title || 'untitled');
  
  await runGBrain(['put', mediaPageSlug, '--content', metadataContent], task.id);

  // 4. 清理临时文件
  try {
    fs.unlinkSync(tempPath);
  } catch (e) {}
}

function generateMediaMarkdown(data, uploadResult) {
  const { type, url, title, metadata = {} } = data;
  const lines = [
    `# ${title}`,
    '',
    `**类型**: ${type === 'image' ? '🖼️ 图片' : type === 'video' ? '🎬 视频' : '🎵 音频'}`,
    `**来源**: ${data.sourceUrl || url}`,
    `**原始URL**: ${url}`,
    ''
  ];

  if (type === 'image' && metadata) {
    lines.push(`**尺寸**: ${metadata.width || '?'} x ${metadata.height || '?'}`);
    if (metadata.alt) lines.push(`**描述**: ${metadata.alt}`);
  }

  if ((type === 'video' || type === 'audio') && metadata) {
    if (metadata.duration) lines.push(`**时长**: ${formatDuration(metadata.duration)}`);
    if (metadata.width && metadata.height) lines.push(`**分辨率**: ${metadata.width}x${metadata.height}`);
  }

  lines.push('');

  if (uploadResult?.storagePath) {
    lines.push(`**存储路径**: ${uploadResult.storagePath}`);
  }

  lines.push('');
  lines.push('---');
  lines.push('');

  // 嵌入媒体（使用 gbrain 支持的格式）
  if (type === 'image') {
    lines.push(`![${title}](${url})`);
  } else if (type === 'video') {
    lines.push(`<video src="${url}" controls></video>`);
  } else if (type === 'audio') {
    lines.push(`<audio src="${url}" controls></audio>`);
  }

  return lines.join('\n');
}

function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return '未知';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function generateSlug(title) {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'untitled';
}

async function downloadFile(url, destPath) {
  return new Promise((resolve, reject) => {
    const protocol = url.startsWith('https:') ? require('https') : require('http');
    const file = fs.createWriteStream(destPath);

    protocol.get(url, { timeout: 30000 }, (response) => {
      if (response.statusCode === 301 || response.statusCode === 302) {
        // 跟随重定向
        downloadFile(response.headers.location, destPath).then(resolve).catch(reject);
        return;
      }

      if (response.statusCode !== 200) {
        reject(new Error(`下载失败: HTTP ${response.statusCode}`));
        return;
      }

      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve();
      });
    }).on('error', (err) => {
      fs.unlink(destPath, () => {});
      reject(err);
    });
  });
}

function runGBrain(args, taskId, parseJson = false) {
  return new Promise((resolve, reject) => {
    const gbrainPath = process.env.GBRAIN_PATH || 'gbrain';
    log.info( `执行: ${gbrainPath} ${args.join(' ')}`, { taskId });

    const child = spawn(gbrainPath, args, {
      env: { ...process.env, FORCE_COLOR: '0' },
      timeout: 300000 // 5分钟超时
    });

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (data) => {
      stdout += data.toString();
    });

    child.stderr.on('data', (data) => {
      stderr += data.toString();
      log.debug( `gbrain stderr`, { taskId, data: data.toString() });
    });

    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(`gbrain 退出码 ${code}: ${stderr || stdout}`));
        return;
      }

      if (parseJson) {
        try {
          const lines = stdout.trim().split('\n');
          const jsonLine = lines.find(l => l.startsWith('{'));
          resolve(jsonLine ? JSON.parse(jsonLine) : { stdout });
        } catch (e) {
          resolve({ stdout });
        }
      } else {
        resolve({ stdout, stderr });
      }
    });

    child.on('error', (err) => {
      reject(new Error(`无法启动 gbrain: ${err.message}`));
    });
  });
}

function processNextTask() {
  if (taskQueue.length === 0) return;
  if (runningTasks.size >= MAX_CONCURRENT) return;

  const task = taskQueue.shift();
  processTask(task);
}

function cleanupOldTasks() {
  const now = Date.now();
  const maxAge = 24 * 60 * 60 * 1000; // 24小时

  for (const [id, task] of runningTasks) {
    if (task.completedAt && (now - task.completedAt > maxAge)) {
      runningTasks.delete(id);
    }
    if (task.failedAt && (now - task.failedAt > maxAge)) {
      runningTasks.delete(id);
    }
  }
}

function sendNotification(title, message) {
  // 使用 macOS osascript 发送通知
  const { spawn } = require('child_process');
  const script = `display notification "${message.replace(/"/g, '\\"')}" with title "${title.replace(/"/g, '\\"')}"`;
  const child = spawn('osascript', ['-e', script]);
  child.on('error', () => {
    // 静默失败，不影响主流程
  });
}

// ============================================
// HTTP 服务器
// ============================================
const server = http.createServer((req, res) => {
  // CORS
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  const url = new URL(req.url, `http://${req.headers.host}`);

  // 健康检查
  if (url.pathname === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      status: 'ok',
      version: VERSION,
      queueLength: taskQueue.length,
      runningTasks: runningTasks.size,
      recentTasks: Array.from(runningTasks.entries())
        .slice(-5)
        .map(([id, t]) => ({ id, status: t.status, type: t.data?.type }))
    }));
    return;
  }

  // 获取任务状态
  if (url.pathname.startsWith('/task/') && req.method === 'GET') {
    const taskId = parseInt(url.pathname.split('/')[2]);
    const task = runningTasks.get(taskId);

    if (!task) {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: '任务不存在' }));
      return;
    }

    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      id: task.id,
      status: task.status,
      type: task.data?.type,
      url: task.data?.url,
      title: task.data?.title,
      createdAt: task.createdAt,
      startedAt: task.startedAt,
      completedAt: task.completedAt,
      failedAt: task.failedAt,
      error: task.error
    }));
    return;
  }

  // 提交收录任务
  if (url.pathname === '/clip' && req.method === 'POST') {
    readBody(req).then(body => {
      let data;
      try {
        data = JSON.parse(body);
      } catch (e) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: '无效的 JSON' }));
        return;
      }

      // 验证必填字段
      if (!data.url) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: '缺少 url 字段' }));
        return;
      }

      // 创建任务
      const taskId = ++taskIdCounter;
      const task = {
        id: taskId,
        data: {
          type: data.type || 'page',
          url: data.url,
          title: data.title || '未命名',
          tags: data.tags || [],
          content: data.content,
          metadata: data.metadata || {},
          sourceUrl: data.sourceUrl || data.url
        },
        status: 'queued',
        createdAt: Date.now()
      };

      taskQueue.push(task);
      runningTasks.set(taskId, task);

      log.info( `任务 ${taskId} 已加入队列`, { type: data.type, url: data.url });

      // 立即返回任务ID
      res.writeHead(202, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        success: true,
        taskId,
        status: 'queued',
        message: '任务已提交，正在后台处理',
        checkStatus: `http://localhost:${PORT}/task/${taskId}`
      }));

      // 启动任务处理
      processNextTask();

    }).catch(err => {
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: err.message }));
    });
    return;
  }

  // 404
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Not Found' }));
});

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

server.listen(PORT, () => {
  log.info(`🧠 GBrain Clipper Server v2.0 运行在 http://localhost:${PORT}`);
  log.info(`日志目录: ${path.join(os.homedir(), 'Library/Logs/gbrain-clipper')}`);
});

// 优雅退出
process.on('SIGTERM', () => {
  log.info( '收到 SIGTERM，正在关闭...');
  server.close(() => process.exit(0));
});

process.on('SIGINT', () => {
  log.info( '收到 SIGINT，正在关闭...');
  server.close(() => process.exit(0));
});
