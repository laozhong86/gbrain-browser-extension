/**
 * GBrain Clipper - 日志模块
 * 支持分级日志、文件轮转、结构化输出
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

class Logger {
  constructor(options = {}) {
    this.level = options.level || process.env.LOG_LEVEL || 'info';
    this.logDir = options.logDir || path.join(os.homedir(), 'Library/Logs/gbrain-clipper');
    this.maxFileSize = options.maxFileSize || 10 * 1024 * 1024; // 10MB
    this.maxFiles = options.maxFiles || 7;
    
    this.levels = {
      debug: 0,
      info: 1,
      warn: 2,
      error: 3,
      fatal: 4
    };

    this.ensureLogDir();
  }

  ensureLogDir() {
    if (!fs.existsSync(this.logDir)) {
      fs.mkdirSync(this.logDir, { recursive: true });
    }
  }

  shouldLog(level) {
    return this.levels[level] >= this.levels[this.level];
  }

  formatMessage(level, message, data = {}) {
    const entry = {
      timestamp: new Date().toISOString(),
      level: level.toUpperCase(),
      message,
      pid: process.pid,
      ...data
    };
    return JSON.stringify(entry);
  }

  write(level, message, data = {}) {
    if (!this.shouldLog(level)) return;

    const line = this.formatMessage(level, message, data);
    
    // 控制台输出
    const consoleMethod = level === 'error' || level === 'fatal' ? 'error' : 
                         level === 'warn' ? 'warn' : 'log';
    console[consoleMethod](line);

    // 文件写入
    this.writeToFile(line);
  }

  writeToFile(line) {
    const date = new Date().toISOString().split('T')[0];
    const logFile = path.join(this.logDir, `${date}.log`);

    try {
      fs.appendFileSync(logFile, line + '\n');
      this.rotateIfNeeded(logFile);
    } catch (err) {
      console.error('日志写入失败:', err.message);
    }
  }

  rotateIfNeeded(logFile) {
    try {
      const stats = fs.statSync(logFile);
      if (stats.size > this.maxFileSize) {
        const timestamp = Date.now();
        fs.renameSync(logFile, `${logFile}.${timestamp}`);
        this.cleanupOldFiles();
      }
    } catch (err) {
      // 忽略轮转错误
    }
  }

  cleanupOldFiles() {
    try {
      const files = fs.readdirSync(this.logDir)
        .filter(f => f.endsWith('.log'))
        .map(f => ({
          name: f,
          path: path.join(this.logDir, f),
          stat: fs.statSync(path.join(this.logDir, f))
        }))
        .sort((a, b) => b.stat.mtime - a.stat.mtime);

      // 保留最近 maxFiles 个文件
      files.slice(this.maxFiles).forEach(f => {
        try {
          fs.unlinkSync(f.path);
        } catch (e) {}
      });
    } catch (err) {
      // 忽略清理错误
    }
  }

  // 便捷方法
  debug(message, data) { this.write('debug', message, data); }
  info(message, data) { this.write('info', message, data); }
  warn(message, data) { this.write('warn', message, data); }
  error(message, data) { this.write('error', message, data); }
  fatal(message, data) { this.write('fatal', message, data); }

  // 性能计时
  time(label) {
    console.time(label);
  }

  timeEnd(label) {
    console.timeEnd(label);
  }

  // 请求日志
  logRequest(req, res, duration) {
    this.info('HTTP请求', {
      method: req.method,
      path: req.url,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.headers['user-agent'],
      ip: req.socket.remoteAddress
    });
  }

  // 任务日志
  logTask(taskId, status, data = {}) {
    this.info(`任务 ${taskId} ${status}`, {
      taskId,
      status,
      ...data
    });
  }
}

// 单例模式
let instance = null;

function getLogger(options) {
  if (!instance) {
    instance = new Logger(options);
  }
  return instance;
}

module.exports = { Logger, getLogger };
