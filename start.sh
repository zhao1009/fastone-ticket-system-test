#!/bin/bash
# 启动票务系统前后端

echo "🚀 启动客户案例工单系统..."

# 启动后端
echo "📦 启动后端服务 (端口 3000)..."
cd /home/ubuntu/.openclaw/workspace/ticket-system/backend
if [ ! -d "node_modules" ]; then
    echo "安装后端依赖..."
    npm install
fi
npm run dev > backend.log 2>&1 &
BACKEND_PID=$!
echo "后端 PID: $BACKEND_PID"

# 等待后端启动
sleep 3

# 启动前端
echo "🎨 启动前端服务 (端口 5173)..."
cd /home/ubuntu/.openclaw/workspace/ticket-system/frontend
if [ ! -d "node_modules" ]; then
    echo "安装前端依赖..."
    npm install
fi
npm run dev > frontend.log 2>&1 &
FRONTEND_PID=$!
echo "前端 PID: $FRONTEND_PID"

echo ""
echo "✅ 服务已启动！"
echo "📱 前端地址: http://localhost:5173"
echo "🔌 后端地址: http://localhost:3000"
echo ""
echo "查看日志:"
echo "  后端: tail -f /home/ubuntu/.openclaw/workspace/ticket-system/backend/backend.log"
echo "  前端: tail -f /home/ubuntu/.openclaw/workspace/ticket-system/frontend/frontend.log"
echo ""
echo "停止服务: kill $BACKEND_PID $FRONTEND_PID"
