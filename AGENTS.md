# GBrain Clipper — AI Agent 开发指南

> 本文档面向 AI Coding Agent。如果你不了解本项目，请先阅读此文件再修改代码。

---

## 项目概述

GBrain Clipper 是一个 Chrome 浏览器扩展 + 本地 Node.js 服务端的组合系统，用于将网页、图片、视频、音频一键收录到 `gbrain` 知识库中。

- **浏览器扩展端**：提供 Popup UI、右键菜单、页面内悬浮按钮、键盘快捷键（Ctrl/Cmd+Shift+G）。
- **服务端**：本地 HTTP 服务器（端口 9876），接收收录请求，后台异步处理（抓取页面 → 生成 Markdown → 调用 `gbrain` CLI 存储）。
- **外部依赖**：`gbrain` CLI 工具必须存在于 PATH 中（或通过 `GBRAIN_PATH` 环境变量指定）。

当前版本：`v2.1.2`（扩展端 + 服务端）。

---

## 修改后自动触发插件更新流程

当修改扩展代码后，按以下步骤自动刷新 Chrome 扩展：

### 1. 版本号更新（必须）

任何功能性修改都必须同步更新版本号，**三个位置**：

1. `manifest.json` → `"version": "x.y.z"`（Chrome 商店/扩展版本）
2. `server.js` → `const VERSION = 'x.y.z'`（服务端 API 返回）
3. `AGENTS.md` → 当前版本声明（本文档顶部）

**版本号规范**：
- 补丁级修复（bugfix）：z + 1（如 2.1.0 → 2.1.1）
- 新功能（feature）：y + 1（如 2.1.0 → 2.2.0）
- 重大变更（breaking）：x + 1（如 2.1.0 → 3.0.0）

### 2. 自动刷新扩展

**方式 A：使用 dev-reload.js（推荐）**

```bash
# 启动文件监视器，修改后自动刷新 Chrome 扩展
node dev-reload.js

# 或一键启动开发环境（检查服务端 + 启动监视）
./dev.sh
```

`dev-reload.js` 会：
- 每秒检查 `manifest.json`, `popup.html`, `popup.js`, `background.js`, `content.js` 的修改时间
- 检测到变化后，通过 AppleScript 自动刷新 `chrome://extensions/` 页面
- 如果 AppleScript 失败，尝试 `chrome-cli reload`

**方式 B：手动刷新**

1. 打开 `chrome://extensions/`
2. 找到 **GBrain Clipper**
3. 点击 🔄 刷新按钮

**注意**：`content.js` 修改后，除了刷新扩展，还需要**刷新目标网页**（F5）才能加载新的 Content Script。

### 3. 验证更新

刷新后检查：
- 扩展卡片上显示新版本号
- `chrome.runtime.getManifest().version` 返回正确版本
- 服务端 `curl http://localhost:9876/health` 返回的 version 一致

---

## 技术栈

| 层级 | 技术 |
|------|------|
| 浏览器扩展 | Chrome Extension Manifest V3，纯 Vanilla JS/HTML/CSS |
| 服务端 | Node.js 18+，内置 `http` 模块（无 Express），无 npm 依赖 |
| 模块系统 | 混合使用：服务端 `.js` 文件用 CommonJS，`*.mjs` 文件用 ES Modules |
| 页面抓取 | 原生 `http`/`https` 模块 + 自定义正则提取；优先尝试 Camofox 渲染抓取 |
| 进程管理 | macOS `launchctl` + LaunchAgent（`com.gbrain.clipper`） |
| 日志 | 自定义 `logger.js`，JSON 结构化日志，文件轮转，默认目录 `~/Library/Logs/gbrain-clipper` |

---

## 代码组织

```
gbrain-browser-extension/
├── manifest.json          # Manifest V3 配置（版本号源）
├── popup.html             # 扩展弹窗 UI（纯 HTML + 内联 CSS）
├── popup.js               # 弹窗逻辑：页面信息加载、收录提交、任务轮询、设置面板
├── background.js          # Service Worker：右键菜单、快捷键、媒体元数据提取、API 通信
├── content.js             # Content Script：在页面媒体元素（img/video/audio）上注入「+」按钮
├── server.js              # Node.js HTTP 服务端：任务队列、异步处理、Markdown 生成
├── fetcher.mjs            # 普通页面抓取器：HTTP 请求 + HTML→Markdown 提取
├── camofox-fetcher.mjs    # Camofox 抓取器：通过 Camofox API 获取 JS 渲染后的页面快照
├── auto-tagger.mjs        # 自动标签推断：基于域名和关键词映射
├── logger.js              # 日志模块：分级日志、文件写入、自动轮转
├── test.js                # 自定义测试运行器：HTTP 集成测试 + 日志模块单元测试
├── auto-reload.js         # 扩展端开发模式自动刷新（检测服务端版本变化）
├── dev-reload.js          # Node 文件监视器：检测代码变化并通过 AppleScript 刷新 Chrome 扩展页
├── dev.sh                 # 一键开发脚本：检查服务端 + 启动文件监视
├── watch.sh               # 基于 fswatch 的文件变化监视脚本
├── install.sh             # macOS 安装脚本：创建 LaunchAgent、启动服务
├── uninstall.sh           # 卸载脚本：停止服务、删除 LaunchAgent
├── test-clip.sh           # Shell 版快速功能测试
└── icons/                 # 扩展图标（16/48/128px PNG + SVG）
```

### 模块职责详解

- **`background.js`**（Service Worker）
  - 安装时注册 5 个右键菜单项（收录页面/图片/视频/媒体链接/选中内容）。
  - 处理 `chrome.contextMenus.onClicked`、键盘快捷键 `save-to-gbrain`。
  - 通过 `chrome.scripting.executeScript` 注入页面脚本提取媒体元数据（尺寸、alt、duration 等）。
  - 监听来自 `popup.js` 和 `content.js` 的 `chrome.runtime.sendMessage`，转发到本地服务端。
  - 默认 API 端点：`http://localhost:9876`。

- **`content.js`**（Content Script）
  - 通过 IIFE 避免重复注入（`window.__gbrain_clipper_injected` 标记）。
  - 扫描页面中的 `img`（>100px）、`video`、`audio` 元素，注入绝对定位的「+」按钮。
  - 使用 `MutationObserver` 监听动态加载的媒体元素。
  - 点击「+」按钮通过 `chrome.runtime.sendMessage` 触发保存，显示 Toast 提示。
  - 注入内联 `<style>` 定义按钮和 Toast 样式（高 `z-index: 2147483647`）。

- **`popup.js`**（Popup 脚本）
  - 加载时查询当前标签页信息，渲染页面图片/视频预览网格。
  - 收录按钮调用 `fetch('http://localhost:9876/clip')`，返回任务 ID 后轮询 `/task/:id`。
  - 支持标签输入（逗号分隔），按 Enter 可快速提交。
  - 提供设置面板修改 API 端点（持久化到 `chrome.storage.local`）。

- **`server.js`**（HTTP 服务端）
  - 端口 9876，内置 `http.createServer`，CORS 全开。
  - 路由：`GET /health`（健康检查）、`POST /clip`（提交任务）、`GET /task/:id`（查询状态）。
  - 任务队列：内存队列 + `Map` 存储，最大并发 `MAX_CONCURRENT = 3`。
  - 任务类型：
    - `page` / `selection` → 抓取页面 → 生成 Markdown → `gbrain put`
    - `image` / `video` / `audio` → 下载到临时目录 → `gbrain files upload-raw` → 创建元数据页面
  - 页面抓取优先使用 `camofox-fetcher.mjs`，失败降级到 `fetcher.mjs`。
  - 标签若用户未提供，调用 `auto-tagger.mjs` 自动推断。
  - 完成后发送 macOS 系统通知（`osascript display notification`）。

---

## 版本号规范

**三个位置必须同步更新**：

1. `manifest.json` → `"version": "x.y.z"`（Chrome 商店/扩展版本）
2. `server.js` → `const VERSION = 'x.y.z'`（服务端 API 返回）
3. `test.js` → 健康检查断言中的 `res.data.version`（集成测试验证）

修改版本时务必同时更新这三处，否则测试会失败。

---

## 开发命令

```bash
# 一键开发模式（检查服务端 + 启动文件监视自动刷新扩展）
./dev.sh

# 仅启动 Node 文件监视器（自动刷新 Chrome 扩展页）
node dev-reload.js

# 仅启动 fswatch 监视器
./watch.sh

# 运行集成测试（需要服务端已运行）
node test.js

# 快速 Shell 功能测试
./test-clip.sh

# 安装为 macOS 系统服务（LaunchAgent）
./install.sh

# 卸载系统服务
./uninstall.sh

# 手动管理服务
launchctl load ~/Library/LaunchAgents/com.gbrain.clipper.plist
launchctl unload ~/Library/LaunchAgents/com.gbrain.clipper.clipper.plist
launchctl start com.gbrain.clipper
launchctl stop com.gbrain.clipper
```

### 文件变更刷新对照表

| 修改文件 | 需要操作 |
|---------|---------|
| `manifest.json` | 刷新扩展（🔄） |
| `popup.html/js` | 刷新扩展（🔄） |
| `background.js` | 刷新扩展（🔄） |
| `content.js` | 刷新扩展（🔄）+ **刷新网页（F5）** |
| `server.js` | 无需操作（LaunchAgent 自动重启或手动 `launchctl restart`） |
| `*.mjs` | 无需操作（服务端动态 import） |

**提示**：使用 `./dev.sh` 或 `node dev-reload.js` 可自动检测文件变化并刷新扩展。

---

## 代码风格指南

1. **语言**：所有注释、日志、UI 文本、文档使用**中文**。代码标识符（变量/函数/文件名）可用英文或拼音。
2. **文件格式**：
   - 服务端 `.js` 使用 CommonJS（`require` / `module.exports`）。
   - 工具模块 `.mjs` 使用 ES Modules（`import` / `export`）。
   - 扩展端 `.js` 使用标准浏览器 JS（`chrome.*` API）。
3. **注释风格**：使用 `// ===` 区块分隔符标注功能模块，如：
   ```javascript
   // ============================================
   // 处理图片提取
   // ============================================
   ```
4. **日志**：服务端使用 `logger.js` 的 JSON 结构化日志；扩展端可用 `console.log` 但避免生产环境噪音。
5. **错误处理**：
   - 网络请求必须有 `try/catch` 兜底。
   - 媒体元数据提取失败时降级为仅保存 URL（不阻塞主流程）。
   - `content.js` 中的脚本注入错误静默处理（某些页面限制 scripting）。
6. **CSS**：`content.js` 内联样式使用 `!important` 避免被页面样式覆盖，`z-index` 使用 `2147483646/2147483647` 确保最顶层。
7. **版本号更新**：修改功能后必须同步更新版本号（详见上文「修改后自动触发插件更新流程」）。

---

## 测试策略

### 测试文件

- **`test.js`**：自定义轻量测试框架（`TestRunner` 类），不依赖 Jest/Mocha。包含：
  - 健康检查（`GET /health`）
  - 任务提交与验证（`POST /clip`，验证 202 和任务 ID）
  - 参数校验（缺少 URL、无效 JSON → 400）
  - 任务状态查询（`GET /task/:id`，存在与不存在）
  - 媒体类型支持（image/video/audio）
  - CORS 预检
  - 404 处理
  - 并发任务提交
  - 日志模块单元测试
- **`test-clip.sh`**：Shell 版快速冒烟测试（健康检查 + 一次收录）。

### 运行测试的前提

1. 服务端必须已在运行（`node server.js` 或通过 LaunchAgent）。
2. `gbrain` CLI 不需要实际可用来通过 HTTP 层的测试（但任务会进入 `failed` 状态）。
3. 若需要端到端测试完整收录流程，确保 `gbrain` 在 PATH 中且配置正确。

### 新增测试

如需添加测试用例，在 `test.js` 中使用 `runner.describe()` + `runner.it()` 模式：

```javascript
runner.describe('新功能测试', () => {
  runner.it('应该做某事', async () => {
    const res = await request('POST', '/clip', { url: '...', title: '...' });
    assert.strictEqual(res.status, 202);
  });
});
```

---

## 安全注意事项

1. **CORS**：`server.js` 中 `Access-Control-Allow-Origin: *`，服务端仅监听 `localhost`，但不要在公网暴露。
2. **用户输入**：
   - `server.js` 的 `readBody` 仅做简单 JSON parse，无深度校验。
   - `generateSlug` 使用正则过滤特殊字符，但文件名生成依赖用户提供的 title，需确保 `gbrain` CLI 内部有进一步防护。
3. **下载安全**：`downloadFile` 跟随 HTTP 301/302 重定向，超时 30 秒，写入 `os.tmpdir()` 临时目录，处理完成后清理。
4. **脚本注入**：`background.js` 使用 `chrome.scripting.executeScript` 读取页面 DOM 信息，不写入 DOM；`content.js` 仅注入按钮和 Toast。
5. **Storage**：扩展使用 `chrome.storage.local` 存储 API 端点配置，不含敏感令牌。
6. **日志**：日志文件写入 `~/Library/Logs/gbrain-clipper/`，包含 URL 和任务信息，注意勿在共享机器上泄露浏览历史。

---

## 部署流程

本项目**无需构建步骤**（无 webpack/vite/babel），直接以源码形式运行。

### 初次安装（macOS）

```bash
# 1. 确保 Node.js 18+ 和 gbrain CLI 已安装
node --version
gbrain --version

# 2. 运行安装脚本
./install.sh

# 3. 加载 unpacked 扩展
#   Chrome → chrome://extensions/ → 开启「开发者模式」→ 「加载已解压的扩展程序」→ 选择本项目目录
```

`install.sh` 会：
- 复制项目到 `~/Projects/gbrain-browser-extension`
- 创建 `~/Library/LaunchAgents/com.gbrain.clipper.plist`
- 启动 launchctl 服务（开机自启、崩溃自动重启）
- 环境变量注入 `PATH`、`GBRAIN_BIN`、`OPENROUTER_API_KEY`（从 `~/.hermes/.env` 读取）

### 更新扩展

直接修改源码后：
- 扩展文件变更 → 在 `chrome://extensions/` 点击 🔄 刷新（或运行 `./dev.sh` 自动刷新）。
- 服务端文件变更 → `launchctl restart com.gbrain.clipper`（或 LaunchAgent 自动重启）。

---

## 环境变量

| 变量 | 说明 | 默认值 |
|------|------|--------|
| `GBRAIN_PATH` | `gbrain` CLI 可执行文件路径 | `gbrain`（从 PATH 查找） |
| `GBRAIN_CLIPPER_PORT` | 服务端监听端口 | `9876` |
| `LOG_LEVEL` | 日志级别（debug/info/warn/error） | `info` |
| `CAMOFOX_URL` | Camofox 服务地址 | `http://127.0.0.1:9377` |
| `OPENROUTER_API_KEY` | OpenRouter API Key（安装脚本注入） | 空 |

---

## 常见问题（给 Agent 的提示）

1. **修改后扩展不生效**：Chrome 缓存扩展文件，必须手动刷新扩展页；`content.js` 修改后还需要刷新目标网页。
2. **版本号不一致**：修改代码后忘记更新版本号会导致扩展显示旧版本。务必同步更新 `manifest.json`、`server.js` 和 `AGENTS.md`。
3. **服务端 500 错误**：检查 `gbrain` CLI 是否在 PATH 中，查看 `~/Library/Logs/gbrain-clipper.error.log`。
4. **Camofox 抓取失败**：服务端会自动降级到普通 `fetcher.mjs`，无需人工干预；若 Camofox 服务未运行，日志会记录 warn。
5. **任务一直 queued**：检查并发数是否达到 `MAX_CONCURRENT = 3`，或服务端进程是否卡住。
6. **不要添加 npm 依赖**：当前项目设计为零 npm 依赖，保持轻量。如需新功能，优先使用 Node.js 内置模块。
7. **不要修改 popup.html 的 CSS 变量主题色**：当前使用固定的 `#f43f5e` / `#e11d48` 玫瑰红渐变，如要调整需同步 `content.js` 中「+」按钮的渐变配色。
