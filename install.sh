#!/bin/bash
# GBrain Clipper 安装脚本

set -e

echo "🧠 GBrain Clipper 安装器"
echo "========================"

# 检查 Node.js
if ! command -v node > /dev/null 2>&1; then
    echo "❌ 错误: 未找到 Node.js，请先安装"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ 错误: Node.js 版本过低，需要 18+"
    exit 1
fi

echo "✓ Node.js $(node --version)"

# 安装路径
INSTALL_DIR="$HOME/Projects/gbrain-browser-extension"
PLIST_PATH="$HOME/Library/LaunchAgents/com.gbrain.clipper.plist"

# 创建目录
mkdir -p "$HOME/Library/Logs"
mkdir -p "$HOME/Library/LaunchAgents"

# 复制文件（如果当前目录就是安装目录则跳过）
if [ "$(pwd)" != "$INSTALL_DIR" ]; then
    echo "→ 复制文件到 $INSTALL_DIR"
    mkdir -p "$INSTALL_DIR"
    cp -r . "$INSTALL_DIR/"
fi

# 卸载旧服务（如果存在）
if launchctl list | grep -q com.gbrain.clipper; then
    echo "→ 卸载旧服务"
    launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

# 安装 LaunchAgent
echo "→ 安装系统服务"
cat > "$PLIST_PATH" << PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>com.gbrain.clipper</string>
    
    <key>ProgramArguments</key>
    <array>
        <string>$(which node)</string>
        <string>${INSTALL_DIR}/server.js</string>
    </array>
    
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>$PATH</string>
        <key>GBRAIN_CLIPPER_PORT</key>
        <string>9876</string>
        <key>GBRAIN_BIN</key>
        <string>${HOME}/.local/share/gbrain/bin/gbrain</string>
        <key>OPENROUTER_API_KEY</key>
        <string>$(grep "^OPENROUTER_API_KEY=" "${HOME}/.hermes/.env" 2>/dev/null | cut -d'=' -f2 || echo '')</string>
    </dict>
    
    <key>WorkingDirectory</key>
    <string>${INSTALL_DIR}</string>
    
    <key>RunAtLoad</key>
    <true/>
    
    <key>KeepAlive</key>
    <dict>
        <key>SuccessfulExit</key>
        <false/>
        <key>Crashed</key>
        <true/>
    </dict>
    
    <key>ThrottleInterval</key>
    <integer>10</integer>
    
    <key>StandardOutPath</key>
    <string>${HOME}/Library/Logs/gbrain-clipper.log</string>
    
    <key>StandardErrorPath</key>
    <string>${HOME}/Library/Logs/gbrain-clipper.error.log</string>
</dict>
</plist>
PLIST

# 加载服务
echo "→ 启动服务"
launchctl load "$PLIST_PATH"

# 等待服务启动
sleep 2

# 验证
if curl -s http://localhost:9876/health > /dev/null 2>&1; then
    echo ""
    echo "✅ GBrain Clipper 安装成功！"
    echo ""
    echo "服务状态:"
    echo "  • 端点: http://localhost:9876"
    echo "  • 健康检查: curl http://localhost:9876/health"
    echo "  • 日志: tail -f ~/Library/Logs/gbrain-clipper.log"
    echo ""
    echo "管理命令:"
    echo "  • 停止: launchctl unload ~/Library/LaunchAgents/com.gbrain.clipper.plist"
    echo "  • 启动: launchctl load ~/Library/LaunchAgents/com.gbrain.clipper.plist"
    echo "  • 重启: launchctl unload ... && launchctl load ..."
    echo ""
    echo "下一步:"
    echo "  1. 在 Chrome/Edge 中打开 chrome://extensions/"
    echo "  2. 开启「开发者模式」"
    echo "  3. 点击「加载已解压的扩展程序」"
    echo "  4. 选择: ${INSTALL_DIR}"
else
    echo ""
    echo "⚠️  服务可能未启动，请检查日志:"
    echo "  tail -f ~/Library/Logs/gbrain-clipper.error.log"
    exit 1
fi
