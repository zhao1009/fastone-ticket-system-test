#!/bin/bash
# Start ticket-system-test frontend and backend.

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${PROJECT_DIR}/backend"
FRONTEND_DIR="${PROJECT_DIR}/frontend"

FRONTEND_PORT=5174
BACKEND_START_PORT=3000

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

echo "Starting ticket-system-test..."

BACKEND_PORT="$(find_free_port "$BACKEND_START_PORT")"

if ! is_port_free "$FRONTEND_PORT"; then
    echo "ERROR: frontend port ${FRONTEND_PORT} is occupied. Stop that process first." >&2
    exit 1
fi

echo "Backend port: ${BACKEND_PORT}"
cd "$BACKEND_DIR"
if [ ! -d "node_modules" ]; then
    npm install
fi
setsid bash -c 'cd "$1" && exec env PORT="$2" npm start' _ "$BACKEND_DIR" "$BACKEND_PORT" > backend.log 2>&1 &
BACKEND_PID=$!

sleep 3

echo "Frontend port: ${FRONTEND_PORT}"
cd "$FRONTEND_DIR"
if [ ! -d "node_modules" ]; then
    npm install
fi
setsid bash -c 'cd "$1" && exec env FRONTEND_PORT="$2" VITE_BACKEND_PORT="$3" npm run dev -- --host 0.0.0.0 --port "$2" --strictPort' _ "$FRONTEND_DIR" "$FRONTEND_PORT" "$BACKEND_PORT" > frontend.log 2>&1 &
FRONTEND_PID=$!

echo
echo "Started."
echo "Frontend: http://localhost:${FRONTEND_PORT}"
echo "Backend:  http://localhost:${BACKEND_PORT}"
echo
echo "Logs:"
echo "  tail -f ${BACKEND_DIR}/backend.log"
echo "  tail -f ${FRONTEND_DIR}/frontend.log"
echo
echo "Stop:"
echo "  kill -TERM -${BACKEND_PID} -${FRONTEND_PID}"
