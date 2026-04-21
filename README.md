# GBrain Clipper - 开发指南

## 版本刷新机制

### 为什么需要手动刷新？

Chrome 扩展为了安全性和性能，会**缓存扩展文件**。修改代码后必须手动刷新才能生效。

### 刷新方式

#### 方式 1：手动刷新（默认）
1. 打开 `chrome://extensions/`
2. 找到 **GBrain Clipper**
3. 点击 **🔄 刷新按钮**
4. 重新打开 popup

#### 方式 2：开发者模式自动刷新（推荐）

**步骤 1：开启开发者模式**
1. 打开 `chrome://extensions/`
2. 右上角开启 **开发者模式**

**步骤 2：使用扩展管理工具**
安装 [Chrome Extension Reloader](https://chrome.google.com/webstore/detail/fimgfedafeadlieiabdeeaodndnlbhid) 或类似工具

**步骤 3：使用命令行刷新**
```bash
# 刷新扩展（需要扩展 ID）
chrome-cli reload -e <扩展ID>
```

#### 方式 3：一键开发脚本（推荐）
```bash
cd ~/Projects/gbrain-browser-extension
./dev.sh
```

这个脚本会：
- 监视文件变化
- 自动刷新 Chrome 扩展页面

---

## 文件变更刷新对照表

| 修改文件 | 需要操作 | 自动刷新 |
|---------|---------|---------|
| `manifest.json` | 点击 🔄 刷新扩展 | dev.sh |
| `popup.html/js` | 点击 🔄 刷新扩展 | dev.sh |
| `background.js` | 点击 🔄 刷新扩展 | dev.sh |
| `content.js` | 点击 🔄 + **刷新网页** | dev.sh + F5 |
| `server.js` | 无需操作 | LaunchAgent 自动重启 |

---

## 版本号规范

- **manifest.json** - 扩展版本（Chrome 商店用）
- **server.js** - 服务端版本（API 返回）
- **popup.html** - 显示 `v...`（由 popup.js 动态替换）

修改版本时，需要同步更新：
1. `manifest.json` 中的 `"version"`
2. `server.js` 中的 `VERSION` 常量
3. `test.js` 中的版本断言
