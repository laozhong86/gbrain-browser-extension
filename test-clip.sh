#!/bin/bash
# 测试收录功能

echo "🧠 测试 GBrain Clipper"
echo "======================"

API="http://localhost:9876"

# 测试健康检查
echo "→ 测试健康检查"
if curl -s "${API}/health" > /dev/null 2>&1; then
    echo "✓ 服务运行正常"
else
    echo "✗ 服务未运行"
    exit 1
fi

# 测试收录
echo "→ 测试收录"
RESPONSE=$(curl -s -X POST "${API}/clip" \
    -H "Content-Type: application/json" \
    -d '{
        "url": "https://example.com/test-page",
        "title": "测试页面",
        "tags": ["test", "demo"]
    }')

echo "响应: $RESPONSE"

if echo "$RESPONSE" | grep -q "success"; then
    echo "✓ 收录成功"
else
    echo "✗ 收录失败"
    exit 1
fi

echo ""
echo "✅ 所有测试通过！"
