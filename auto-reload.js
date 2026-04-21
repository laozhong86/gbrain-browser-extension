// 开发模式自动刷新
// 通过 chrome.runtime.reload() 实现热更新

(function() {
  'use strict';

  // 只在开发模式启用
  if (!chrome.runtime.getManifest().version.includes('dev')) {
    return;
  }

  const CHECK_INTERVAL = 2000; // 每2秒检查一次
  const STORAGE_KEY = '__gbrain_last_reload';

  // 检查是否需要刷新
  async function checkForUpdate() {
    try {
      const response = await fetch('http://localhost:9876/health');
      const data = await response.json();
      
      // 如果服务端版本比当前扩展新，触发刷新
      const currentVersion = chrome.runtime.getManifest().version;
      const serverVersion = data.version;
      
      if (serverVersion && serverVersion !== currentVersion) {
        console.log(`[GBrain] 检测到新版本: ${currentVersion} → ${serverVersion}`);
        
        // 记录刷新时间，避免频繁刷新
        const lastReload = await chrome.storage.local.get(STORAGE_KEY);
        const now = Date.now();
        
        if (!lastReload[STORAGE_KEY] || (now - lastReload[STORAGE_KEY]) > 10000) {
          await chrome.storage.local.set({ [STORAGE_KEY]: now });
          console.log('[GBrain] 正在自动刷新扩展...');
          chrome.runtime.reload();
        }
      }
    } catch (err) {
      // 服务端可能未启动，静默处理
    }
  }

  // 启动检查
  setInterval(checkForUpdate, CHECK_INTERVAL);
  
  console.log('[GBrain] 开发模式自动刷新已启用');
})();
