#!/bin/bash
# GBrain Clipper 卸载脚本

set -e

PLIST_PATH="$HOME/Library/LaunchAgents/com.gbrain.clipper.plist"
INSTALL_DIR="$HOME/Projects/gbrain-browser-extension"

echo "🧠 GBrain Clipper 卸载器"
echo "========================"

# 停止服务
if launchctl list | grep -q com.gbrain.clipper; then
    echo "→ 停止服务"
    launchctl unload "$PLIST_PATH" 2>/dev/null || true
fi

# 删除 plist
if [ -f "$PLIST_PATH" ]; then
    echo "→ 删除系统服务配置"
    rm "$PLIST_PATH"
fi

# 询问是否删除安装目录
if [ -d "$INSTALL_DIR" ]; then
    read -p "→ 是否删除安装目录? [y/N] " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        rm -rf "$INSTALL_DIR"
        echo "✓ 已删除 $INSTALL_DIR"
    fi
fi

echo ""
echo "✅ GBrain Clipper 已卸载"
