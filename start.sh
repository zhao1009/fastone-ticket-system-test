#!/bin/bash
# 启动票务系统前后端

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${PROJECT_DIR}/backend"
FRONTEND_DIR="${PROJECT_DIR}/frontend"

is_port_free() {
    local port="$1"
    node -e "
const net = require('net');
const port = Number(process.argv[1]);
const server = net.createServer();
server.once('error', () => process.exit(1));
server.once('listening', () => server.close(() => process.exit(0)));
server.listen(port, '0.0.0.0');
" "$port" >/dev/null 2>&1
}

find_free_port() {
    local port="$1"
    while ! is_port_free "$port"; do
        port=$((port + 1))
    done
    echo "$port"
}

echo "🚀 启动客户案例工单系统..."

BACKEND_PORT="$(find_free_port 3000)"
FRONTEND_PORT="$(find_free_port 5174)"

# 启动后端
echo "📦 启动后端服务 (端口 ${BACKEND_PORT})..."
cd "${BACKEND_DIR}"
if [ ! -d "node_modules" ]; then
    echo "安装后端依赖..."
    npm install
fi
setsid bash -c 'cd "$1" && exec env PORT="$2" npm run dev' _ "${BACKEND_DIR}" "${BACKEND_PORT}" > backend.log 2>&1 &
BACKEND_PID=$!
echo "后端 PID: $BACKEND_PID"

# 等待后端启动
sleep 3

# 启动前端
echo "🎨 启动前端服务 (端口 ${FRONTEND_PORT})..."
cd "${FRONTEND_DIR}"
if [ ! -d "node_modules" ]; then
    echo "安装前端依赖..."
    npm install
fi
setsid bash -c 'cd "$1" && exec env FRONTEND_PORT="$2" VITE_BACKEND_PORT="$3" npm run dev -- --host 0.0.0.0 --port "$2"' _ "${FRONTEND_DIR}" "${FRONTEND_PORT}" "${BACKEND_PORT}" > frontend.log 2>&1 &
FRONTEND_PID=$!
echo "前端 PID: $FRONTEND_PID"

echo ""
echo "✅ 服务已启动！"
echo "📱 前端地址: http://localhost:${FRONTEND_PORT}"
echo "🔌 后端地址: http://localhost:${BACKEND_PORT}"
echo ""
echo "查看日志:"
echo "  后端: tail -f ${BACKEND_DIR}/backend.log"
echo "  前端: tail -f ${FRONTEND_DIR}/frontend.log"
echo ""
echo "停止服务: kill -TERM -$BACKEND_PID -$FRONTEND_PID"
