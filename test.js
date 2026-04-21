#!/usr/bin/env node
/**
 * GBrain Clipper - 测试模块
 * 单元测试、集成测试、端到端测试
 */

const http = require('http');
const assert = require('assert');

// 测试配置
const API_URL = 'http://localhost:9876';
const TEST_TIMEOUT = 30000;

// 颜色输出
const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m'
};

class TestRunner {
  constructor() {
    this.tests = [];
    this.passed = 0;
    this.failed = 0;
    this.skipped = 0;
  }

  describe(name, fn) {
    console.log(`\n${colors.blue}📦 ${name}${colors.reset}`);
    fn();
  }

  it(name, fn) {
    this.tests.push({ name, fn });
  }

  skip(name, fn) {
    this.tests.push({ name, fn, skip: true });
  }

  async run() {
    console.log(`${colors.blue}🧪 开始运行测试...${colors.reset}\n`);
    const startTime = Date.now();

    for (const test of this.tests) {
      if (test.skip) {
        console.log(`${colors.yellow}⏭️  SKIP: ${test.name}${colors.reset}`);
        this.skipped++;
        continue;
      }

      try {
        await Promise.race([
          test.fn(),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('测试超时')), TEST_TIMEOUT)
          )
        ]);
        console.log(`${colors.green}✅ PASS: ${test.name}${colors.reset}`);
        this.passed++;
      } catch (err) {
        console.log(`${colors.red}❌ FAIL: ${test.name}${colors.reset}`);
        console.log(`   ${colors.red}${err.message}${colors.reset}`);
        this.failed++;
      }
    }

    const duration = Date.now() - startTime;
    this.printSummary(duration);
  }

  printSummary(duration) {
    console.log(`\n${colors.blue}📊 测试摘要${colors.reset}`);
    console.log(`   总计: ${this.tests.length}`);
    console.log(`   ${colors.green}通过: ${this.passed}${colors.reset}`);
    console.log(`   ${colors.red}失败: ${this.failed}${colors.reset}`);
    console.log(`   ${colors.yellow}跳过: ${this.skipped}${colors.reset}`);
    console.log(`   耗时: ${duration}ms`);
    
    if (this.failed > 0) {
      process.exit(1);
    }
  }
}

// HTTP 请求辅助函数
function request(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 9876,
      path,
      method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, data: parsed });
        } catch {
          resolve({ status: res.statusCode, data: body });
        }
      });
    });

    req.on('error', reject);
    
    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

// ============================================
// 测试用例
// ============================================
const runner = new TestRunner();

// 健康检查测试
runner.describe('健康检查', () => {
  runner.it('GET /health 应该返回服务状态', async () => {
    const res = await request('GET', '/health');
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.data.status, 'ok');
    assert.strictEqual(res.data.version, '2.0.2');
  });
});

// 任务提交测试
runner.describe('任务提交', () => {
  runner.it('POST /clip 应该创建新任务', async () => {
    const res = await request('POST', '/clip', {
      type: 'page',
      url: 'https://example.com/test',
      title: '测试页面',
      tags: ['测试']
    });
    
    assert.strictEqual(res.status, 202);
    assert.strictEqual(res.data.success, true);
    assert.ok(res.data.taskId, '应该返回任务ID');
    assert.strictEqual(res.data.status, 'queued');
    
    // 保存任务ID用于后续测试
    global.testTaskId = res.data.taskId;
  });

  runner.it('POST /clip 缺少 url 应该返回 400', async () => {
    const res = await request('POST', '/clip', {
      type: 'page',
      title: '测试页面'
    });
    
    assert.strictEqual(res.status, 400);
    assert.ok(res.data.error, '应该返回错误信息');
  });

  runner.it('POST /clip 无效 JSON 应该返回 400', async () => {
    const res = await request('POST', '/clip', 'invalid json');
    assert.strictEqual(res.status, 400);
  });
});

// 任务状态查询测试
runner.describe('任务状态查询', () => {
  runner.it('GET /task/:id 应该返回任务状态', async () => {
    // 等待任务创建
    await new Promise(r => setTimeout(r, 1000));
    
    const res = await request('GET', `/task/${global.testTaskId}`);
    assert.strictEqual(res.status, 200);
    assert.ok(['queued', 'running', 'completed', 'failed'].includes(res.data.status));
  });

  runner.it('GET /task/99999 应该返回 404', async () => {
    const res = await request('GET', '/task/99999');
    assert.strictEqual(res.status, 404);
  });
});

// 媒体类型测试
runner.describe('媒体类型支持', () => {
  runner.it('应该支持图片收录', async () => {
    const res = await request('POST', '/clip', {
      type: 'image',
      url: 'https://example.com/image.jpg',
      title: '测试图片'
    });
    
    assert.strictEqual(res.status, 202);
    assert.strictEqual(res.data.success, true);
  });

  runner.it('应该支持视频收录', async () => {
    const res = await request('POST', '/clip', {
      type: 'video',
      url: 'https://example.com/video.mp4',
      title: '测试视频'
    });
    
    assert.strictEqual(res.status, 202);
    assert.strictEqual(res.data.success, true);
  });

  runner.it('应该支持音频收录', async () => {
    const res = await request('POST', '/clip', {
      type: 'audio',
      url: 'https://example.com/audio.mp3',
      title: '测试音频'
    });
    
    assert.strictEqual(res.status, 202);
    assert.strictEqual(res.data.success, true);
  });
});

// CORS 测试
runner.describe('CORS 支持', () => {
  runner.it('OPTIONS 请求应该返回 200', async () => {
    const res = await request('OPTIONS', '/clip');
    assert.strictEqual(res.status, 200);
  });
});

// 错误处理测试
runner.describe('错误处理', () => {
  runner.it('访问不存在的路径应该返回 404', async () => {
    const res = await request('GET', '/not-found');
    assert.strictEqual(res.status, 404);
  });

  runner.it('POST 到不支持的路径应该返回 404', async () => {
    const res = await request('POST', '/not-found', { test: true });
    assert.strictEqual(res.status, 404);
  });
});

// 并发测试
runner.describe('并发处理', () => {
  runner.it('应该能同时处理多个任务', async () => {
    const promises = [];
    for (let i = 0; i < 5; i++) {
      promises.push(request('POST', '/clip', {
        type: 'page',
        url: `https://example.com/concurrent-${i}`,
        title: `并发测试 ${i}`
      }));
    }
    
    const results = await Promise.all(promises);
    
    results.forEach((res, i) => {
      assert.strictEqual(res.status, 202, `任务 ${i} 应该成功创建`);
      assert.strictEqual(res.data.success, true);
    });
  });
});

// 日志模块测试
runner.describe('日志模块', () => {
  runner.it('应该能创建日志实例', () => {
    const { Logger } = require('./logger');
    const logger = new Logger({ level: 'debug' });
    assert.ok(logger, '日志实例应该创建成功');
  });

  runner.it('应该能写入不同级别的日志', () => {
    const { Logger } = require('./logger');
    const logger = new Logger({ level: 'debug' });
    
    // 这些不应该抛出错误
    logger.debug('调试日志');
    logger.info('信息日志');
    logger.warn('警告日志');
    logger.error('错误日志');
  });
});

// 运行测试
if (require.main === module) {
  runner.run().catch(err => {
    console.error('测试运行失败:', err);
    process.exit(1);
  });
}

module.exports = { TestRunner, request };
