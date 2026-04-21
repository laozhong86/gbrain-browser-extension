#!/bin/bash
# GBrain Clipper - 一键开发脚本
# 同时启动: 服务端 + 文件监视自动刷新

echo "🚀 启动 GBrain Clipper 开发环境..."

# 获取脚本所在目录
DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$DIR"

# 颜色输出
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 1. 确保服务端在运行
echo -e "${BLUE}📡 检查服务端状态...${NC}"
if ! curl -s http://localhost:9876/health > /dev/null 2>&1; then
    echo -e "${YELLOW}⚠️ 服务端未运行，正在启动...${NC}"
    launchctl start com.gbrain.clipper
    sleep 2
    if curl -s http://localhost:9876/health > /dev/null 2>&1; then
        echo -e "${GREEN}✅ 服务端已启动${NC}"
    else
        echo -e "${YELLOW}⚠️ 服务端启动失败，请手动检查${NC}"
    fi
else
    echo -e "${GREEN}✅ 服务端运行中${NC}"
fi

# 2. 启动文件监视
echo -e "${BLUE}👀 启动文件监视...${NC}"
echo -e "${YELLOW}提示: 修改文件后会自动刷新 Chrome 扩展${NC}"
echo ""

# 使用 nodemon 或 node 监视
if command -v nodemon &> /dev/null; then
    nodemon --watch manifest.json --watch popup.html --watch popup.js --watch background.js --watch content.js --exec "node dev-reload.js"
else
    node dev-reload.js
fi
