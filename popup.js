// GBrain Clipper - Popup Script (异步任务版)

const API_URL = 'http://localhost:9876';

// 状态管理
let currentTaskId = null;
let statusCheckInterval = null;

// 初始化
document.addEventListener('DOMContentLoaded', async () => {
  // 显示版本号
  displayVersion();
  
  // 加载当前页面信息
  await loadPageInfo();

  // 绑定事件
  document.getElementById('saveBtn').addEventListener('click', handleSave);
  document.getElementById('settingsBtn').addEventListener('click', toggleSettings);
  document.getElementById('saveSettings').addEventListener('click', saveSettings);

  // 标签输入增强
  const tagsInput = document.getElementById('tags');
  tagsInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    }
  });

  // 检查是否有进行中的任务
  checkPendingTasks();
});

async function loadPageInfo() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    document.getElementById('pageUrl').textContent = tab.url;
    document.getElementById('pageTitle').textContent = tab.title || '未命名页面';

    // 尝试获取页面媒体信息
    const response = await chrome.runtime.sendMessage({ action: 'getPageInfo' });
    if (response) {
      renderMediaPreview(response);
    }
  } catch (err) {
    console.error('获取页面信息失败:', err);
  }
}

function renderMediaPreview(pageInfo) {
  const container = document.getElementById('mediaPreview');
  if (!container) return;

  container.innerHTML = '';

  // 显示图片预览
  if (pageInfo.images && pageInfo.images.length > 0) {
    const imgSection = document.createElement('div');
    imgSection.className = 'media-section';
    imgSection.innerHTML = '<div class="section-title">🖼️ 页面图片</div>';

    const imgGrid = document.createElement('div');
    imgGrid.className = 'image-grid';

    pageInfo.images.forEach(img => {
      const item = document.createElement('div');
      item.className = 'image-item';
      item.innerHTML = `
        <img src="${img.src}" alt="${img.alt || ''}" loading="lazy">
        <button class="add-btn" data-url="${img.src}" data-type="image" title="收录此图片">+</button>
      `;
      imgGrid.appendChild(item);
    });

    imgSection.appendChild(imgGrid);
    container.appendChild(imgSection);

    // 绑定图片收录按钮
    imgGrid.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => saveMedia(btn.dataset.url, btn.dataset.type));
    });
  }

  // 显示视频/音频
  if (pageInfo.videos && pageInfo.videos.length > 0) {
    const vidSection = document.createElement('div');
    vidSection.className = 'media-section';
    vidSection.innerHTML = '<div class="section-title">🎬 媒体</div>';

    pageInfo.videos.forEach(vid => {
      const item = document.createElement('div');
      item.className = 'media-item';
      
      if (vid.type === 'video') {
        // 视频显示缩略图
        const posterUrl = vid.poster || '';
        item.innerHTML = `
          <div class="video-preview" style="position: relative; width: 100%; height: 80px; background: #1e293b; border-radius: 8px; overflow: hidden; margin-bottom: 8px;">
            ${posterUrl ? `<img src="${posterUrl}" style="width: 100%; height: 100%; object-fit: cover;" onerror="this.style.display='none'">` : ''}
            <div style="position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 24px;">▶️</div>
            <button class="btn-small" data-url="${vid.src}" data-type="${vid.type}" style="position: absolute; top: 4px; right: 4px; z-index: 10;">收录</button>
          </div>
          <div style="display: flex; justify-content: space-between; align-items: center;">
            <span style="font-size: 12px; color: #94a3b8;">🎬 视频</span>
            ${vid.duration ? `<span style="font-size: 11px; color: #64748b;">${formatDuration(vid.duration)}</span>` : ''}
          </div>
        `;
      } else {
        // 音频显示简单样式
        item.innerHTML = `
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 8px; background: #1e293b; border-radius: 8px;">
            <span>🎵 音频</span>
            <button class="btn-small" data-url="${vid.src}" data-type="${vid.type}">收录</button>
          </div>
        `;
      }
      
      vidSection.appendChild(item);
    });

    container.appendChild(vidSection);

    vidSection.querySelectorAll('button').forEach(btn => {
      btn.addEventListener('click', () => saveMedia(btn.dataset.url, btn.dataset.type));
    });
  }
}

async function handleSave() {
  const saveBtn = document.getElementById('saveBtn');
  const status = document.getElementById('status');

  if (saveBtn.disabled) return;

  const title = document.getElementById('pageTitle').textContent;
  const url = document.getElementById('pageUrl').textContent;
  const tagsInput = document.getElementById('tags');
  const tags = tagsInput.value.split(',').map(t => t.trim()).filter(Boolean);

  // 禁用按钮，显示加载状态
  saveBtn.disabled = true;
  saveBtn.innerHTML = '<span class="spinner"></span> 提交中...';
  status.textContent = '正在提交任务...';
  status.className = 'status info';

  try {
    const response = await fetch(`${API_URL}/clip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'page',
        url,
        title,
        tags,
        sourceUrl: url
      })
    });

    const result = await response.json();

    if (result.success) {
      currentTaskId = result.taskId;
      status.textContent = `✅ 任务已提交 (ID: ${result.taskId})`;
      status.className = 'status success';
      saveBtn.innerHTML = '✓ 已提交';

      // 开始轮询任务状态
      startStatusCheck(result.taskId);

      // 3秒后关闭 popup
      setTimeout(() => {
        window.close();
      }, 3000);
    } else {
      throw new Error(result.error || '提交失败');
    }
  } catch (err) {
    status.textContent = `❌ ${err.message}`;
    status.className = 'status error';
    saveBtn.disabled = false;
    saveBtn.innerHTML = '重试收录';
  }
}

async function saveMedia(url, type) {
  const status = document.getElementById('status');
  status.textContent = `正在提交${type === 'image' ? '图片' : type === 'video' ? '视频' : '音频'}...`;
  status.className = 'status info';

  try {
    const response = await fetch(`${API_URL}/clip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        url,
        title: document.getElementById('pageTitle').textContent,
        sourceUrl: document.getElementById('pageUrl').textContent
      })
    });

    const result = await response.json();

    if (result.success) {
      status.textContent = `✅ ${type === 'image' ? '图片' : type === 'video' ? '视频' : '音频'}任务已提交`;
      status.className = 'status success';
      setTimeout(() => window.close(), 2000);
    } else {
      throw new Error(result.error);
    }
  } catch (err) {
    status.textContent = `❌ ${err.message}`;
    status.className = 'status error';
  }
}

function startStatusCheck(taskId) {
  if (statusCheckInterval) clearInterval(statusCheckInterval);

  statusCheckInterval = setInterval(async () => {
    try {
      const response = await fetch(`${API_URL}/task/${taskId}`, {
        method: 'GET',
        headers: { 'Content-Type': 'application/json' }
      });
      
      if (!response.ok) {
        // 服务端暂时不可用，继续等待
        console.log('状态检查: 服务端返回', response.status);
        return;
      }
      
      const task = await response.json();

      if (task.status === 'completed') {
        showNotification('✅ 收录完成', task.title || '页面已成功保存');
        clearInterval(statusCheckInterval);
        statusCheckInterval = null;
      } else if (task.status === 'failed') {
        showNotification('❌ 收录失败', task.error || '未知错误');
        clearInterval(statusCheckInterval);
        statusCheckInterval = null;
      }
      // queued 或 running 状态继续等待
    } catch (err) {
      // 网络错误，静默处理，继续轮询
      console.log('状态检查失败:', err.message);
    }
  }, 3000); // 每3秒检查一次
}

function checkPendingTasks() {
  // 检查本地存储中是否有未完成的任务
  chrome.storage.local.get(['pendingTasks'], (result) => {
    const tasks = result.pendingTasks || [];
    if (tasks.length > 0) {
      const status = document.getElementById('status');
      status.textContent = `⏳ 有 ${tasks.length} 个任务正在处理中...`;
      status.className = 'status warning';
    }
  });
}

// 格式化时长
function formatDuration(seconds) {
  if (!seconds || isNaN(seconds)) return '';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function showNotification(title, message) {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'icons/icon128.png',
    title,
    message: message.slice(0, 100)
  });
}

// 设置相关
function toggleSettings() {
  const panel = document.getElementById('settingsPanel');
  panel.classList.toggle('hidden');

  if (!panel.classList.contains('hidden')) {
    chrome.storage.local.get(['gbrain_api_endpoint'], (result) => {
      document.getElementById('apiEndpoint').value = result.gbrain_api_endpoint || API_URL;
    });
  }
}

function saveSettings() {
  const endpoint = document.getElementById('apiEndpoint').value.trim();
  chrome.storage.local.set({ gbrain_api_endpoint: endpoint }, () => {
    document.getElementById('settingsPanel').classList.add('hidden');
    showNotification('设置已保存', `API 端点: ${endpoint}`);
  });
}

// 显示版本号
function displayVersion() {
  const manifest = chrome.runtime.getManifest();
  const version = manifest.version;
  const badge = document.getElementById('versionBadge');
  if (badge) {
    badge.textContent = `v${version}`;
  }
}
