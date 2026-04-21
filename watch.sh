#!/bin/bash
# GBrain Clipper - 开发监视脚本
# 自动检测文件变化并刷新 Chrome 扩展

echo "👀 监视文件变化..."
echo "按 Ctrl+C 停止"

# 使用 fswatch 或 nodemon 监视文件变化
if command -v fswatch &> /dev/null; then
    fswatch -o \
        manifest.json \
        popup.html \
        popup.js \
        background.js \
        content.js \
        icons/ \
    | while read f; do
        echo "🔄 检测到变化，刷新扩展..."
        # 通过 AppleScript 刷新 Chrome 扩展页面
        osascript -e '
            tell application "Google Chrome"
                set extURL to "chrome://extensions/"
                set found to false
                repeat with w in windows
                    repeat with t in tabs of w
                        if URL of t starts with extURL then
                            set active tab of w to t
                            tell t to reload
                            set found to true
                            exit repeat
                        end if
                    end repeat
                    if found then exit repeat
                end repeat
                if not found then
                    tell front window to make new tab with properties {URL:extURL}
                end if
            end tell
        ' 2>/dev/null
    done
else
    echo "⚠️ 请先安装 fswatch: brew install fswatch"
    echo "或者手动刷新: chrome://extensions/ → 🔄"
fi
