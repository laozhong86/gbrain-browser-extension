# GBrain Clipper + 按钮功能

## 功能概述

将视频、图片、音频元素的添加按钮做成一个 **+ 号图形按钮**，放在元素**内侧右上角**。

## 实现细节

### Content Script (`content.js`)

#### 核心功能
1. **自动扫描媒体元素**
   - 页面加载完成后自动扫描所有 `img`、`video`、`audio` 元素
   - 使用 `MutationObserver` 监听动态添加的媒体元素
   - 过滤条件：图片宽度大于 100px

2. **+ 按钮定位**
   - 位置：元素内侧右上角 (`top: 8px; right: 8px`)
   - 确保媒体元素有相对定位（如果原来是 `static`）
   - 使用 `absolute` 定位在元素内部

3. **按钮样式**
   - 圆形按钮 (`border-radius: 50%`)
   - 尺寸：28x28px
   - 背景：渐变红色 (`#f43f5e` → `#e11d48`)
   - 白色 + 号文字，18px，粗体
   - 白色边框 + 阴影效果

4. **交互效果**
   - **悬停显示**：鼠标进入媒体元素时，按钮淡入并放大 (`opacity: 1`, `scale: 1`)
   - **离开隐藏**：鼠标离开媒体元素时，按钮淡出并缩小 (`opacity: 0`, `scale: 0.8`)
   - **悬停放大**：鼠标悬停在按钮上时，按钮放大到 1.1 倍
   - **点击反馈**：点击时缩小到 0.95 倍，然后恢复

5. **类型指示点**
   按钮右下角有小圆点指示媒体类型：
   - 🔵 蓝色 - 图片
   - 🟣 紫色 - 视频
   - 🟢 绿色 - 音频

6. **点击处理**
   - 阻止事件冒泡（避免触发媒体播放等默认行为）
   - 发送消息到 background script
   - 显示收录成功提示 (Toast)

### Background Script (`background.js`)

新增 `saveMedia` 消息处理：
- 接收媒体类型、URL、标题、元数据
- 调用 `saveToGBrain()` 发送到服务器
- 显示系统通知

### 数据流

```
用户悬停媒体元素
        ↓
显示 + 按钮（淡入动画）
        ↓
用户点击 + 按钮
        ↓
发送消息到 background.js
        ↓
POST 到 http://localhost:9876/clip
        ↓
Server 返回 202 (任务已排队)
        ↓
显示 Toast 提示"已提交收录"
        ↓
后台异步处理：
  1. 下载媒体文件
  2. gbrain files upload-raw 上传
  3. 创建元数据页面
  4. 发送系统通知
```

## 文件变更

| 文件 | 变更 |
|------|------|
| `content.js` | 完全重写：移除旧 toolbar，实现 + 按钮 |
| `background.js` | 新增 `saveMedia` 消息处理 |
| `test-plus-button.html` | 新增测试页面 |

## 测试方法

1. 加载扩展后访问测试页面：
   ```bash
   open ~/Projects/gbrain-browser-extension/test-plus-button.html
   ```

2. 将鼠标悬停在图片/视频/音频上

3. 观察右上角是否出现 + 按钮

4. 点击按钮，观察 Toast 提示

## 注意事项

- 按钮使用 `!important` 确保样式优先级
- z-index 设置为 2147483646（仅次于 Toast）
- 避免为 GBrain 自己的 UI 元素添加按钮
- 动态内容（如懒加载图片）会在 500ms 延迟后自动扫描
