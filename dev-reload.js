#!/usr/bin/env node
/**
 * GBrain Clipper - 开发自动刷新工具
 * 监视文件变化并自动刷新 Chrome 扩展
 * 
 * 用法: node dev-reload.js
 */

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const WATCH_FILES = [
  'manifest.json',
  'popup.html',
  'popup.js',
  'background.js',
  'content.js',
  'server.js',
  'fetcher.mjs'
];

let isReloading = false;
let pendingReload = false;

console.log('👀 GBrain Clipper 开发监视器');
console.log('📁 监视文件:', WATCH_FILES.join(', '));
console.log('🔄 修改后自动刷新 Chrome 扩展');
console.log('按 Ctrl+C 停止\n');

// 获取文件修改时间
function getMtimes() {
  const mtimes = {};
  for (const file of WATCH_FILES) {
    try {
      const stat = fs.statSync(file);
      mtimes[file] = stat.mtimeMs;
    } catch (err) {
      mtimes[file] = 0;
    }
  }
  return mtimes;
}

let lastMtimes = getMtimes();

// 刷新 Chrome 扩展
function reloadExtension() {
  if (isReloading) {
    pendingReload = true;
    return;
  }

  isReloading = true;
  console.log(`🔄 ${new Date().toLocaleTimeString()} 检测到变化，刷新扩展...`);

  // 方法1: 通过 AppleScript 刷新 chrome://extensions/ 页面
  const script = `
    tell application "Google Chrome"
      set extURL to "chrome://extensions/"
      set found to false
      repeat with w in windows
        repeat with t in tabs of w
          if URL of t starts with extURL then
            tell t to reload
            set found to true
            exit repeat
          end if
        end repeat
        if found then exit repeat
      end repeat
    end tell
  `;

  exec(`osascript -e '${script}'`, (err) => {
    if (err) {
      // 方法2: 如果 AppleScript 失败，尝试使用 chrome-cli
      exec('chrome-cli reload', (err2) => {
        if (err2) {
          console.log('⚠️ 自动刷新失败，请手动刷新: chrome://extensions/');
        }
      });
    }

    setTimeout(() => {
      isReloading = false;
      if (pendingReload) {
        pendingReload = false;
        reloadExtension();
      }
    }, 2000);
  });
}

// 检查变化
function checkChanges() {
  const currentMtimes = getMtimes();
  let changed = false;

  for (const file of WATCH_FILES) {
    if (currentMtimes[file] !== lastMtimes[file]) {
      console.log(`📝 文件变化: ${file}`);
      changed = true;
    }
  }

  if (changed) {
    lastMtimes = currentMtimes;
    reloadExtension();
  }
}

// 开始监视
setInterval(checkChanges, 1000);

// 初始刷新
reloadExtension();
