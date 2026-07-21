#!/bin/bash
# Switch ticket-system-test into the production ticket-system directory.
#
# This script is intentionally guarded. It does nothing destructive unless run
# with --execute and an interactive YES confirmation.
#
# Usage:
#   ./scripts/switch-test-to-production.sh --execute
#
# What it does:
#   1. Run ticket-system-test's case sync script once.
#   2. Rename current ticket-system to ticket-system-old-<date>.
#   3. Stop currently running ticket-system and ticket-system-test processes.
#   4. Copy ticket-system-test to ticket-system.
#   5. Generate a production start.sh using frontend port 5173 and backend
#      port 3000, with backend auto-increment if occupied.

set -Eeuo pipefail

WORKSPACE_DIR="/home/ubuntu/.openclaw/workspace"
TEST_DIR="${WORKSPACE_DIR}/ticket-system-test"
PROD_DIR="${WORKSPACE_DIR}/ticket-system"
STAMP="$(date +%Y%m%d_%H%M%S)"
OLD_PROD_DIR="${WORKSPACE_DIR}/ticket-system-old-${STAMP}"
TEST_DB="${TEST_DIR}/backend/database.sqlite"
SYNC_SCRIPT="${TEST_DIR}/backend/scripts/sync-tickets-from-source.js"

FRONTEND_PORT=5173
BACKEND_START_PORT=3000

EXECUTE=0
if [ "${1:-}" = "--execute" ]; then
  EXECUTE=1
fi

log() {
  printf '\n==> %s\n' "$1"
}

fail() {
  printf 'ERROR: %s\n' "$1" >&2
  exit 1
}

require_execute() {
  if [ "$EXECUTE" -ne 1 ]; then
    cat <<EOF
Dry run only. No changes were made.

This script will replace:
  ${PROD_DIR}

with a copy of:
  ${TEST_DIR}

Run this command to actually switch:
  ${TEST_DIR}/scripts/switch-test-to-production.sh --execute
EOF
    exit 0
  fi
}

preflight() {
  log "Preflight checks"
  [ -d "$TEST_DIR" ] || fail "Missing test directory: $TEST_DIR"
  [ -d "$PROD_DIR" ] || fail "Missing production directory: $PROD_DIR"
  [ -f "$TEST_DB" ] || fail "Missing test database: $TEST_DB"
  [ -f "$SYNC_SCRIPT" ] || fail "Missing sync script: $SYNC_SCRIPT"
  command -v node >/dev/null || fail "node is required"
  command -v npm >/dev/null || fail "npm is required"
  command -v tar >/dev/null || fail "tar is required"
  [ ! -e "$OLD_PROD_DIR" ] || fail "Backup target already exists: $OLD_PROD_DIR"

  if [ -n "$(git -C "$TEST_DIR" status --porcelain)" ]; then
    printf 'WARNING: ticket-system-test has uncommitted changes:\n'
    git -C "$TEST_DIR" status --short
  fi
}

confirm() {
  cat <<EOF

About to perform production switch:
  Source test project: ${TEST_DIR}
  Current production: ${PROD_DIR}
  Production backup:  ${OLD_PROD_DIR}
  Frontend port:      ${FRONTEND_PORT}
  Backend start port: ${BACKEND_START_PORT}

EOF
  read -r -p "Type YES to continue: " answer
  [ "$answer" = "YES" ] || fail "Cancelled"
}

sync_cases_into_test() {
  log "Step 1/5: Sync case data into ticket-system-test"
  local db_backup="${TEST_DIR}/backend/database.sqlite.backup.before_switch_case_sync_${STAMP}"
  cp "$TEST_DB" "$db_backup"
  echo "Backed up test DB to: $db_backup"
  (cd "${TEST_DIR}/backend" && node scripts/sync-tickets-from-source.js)
}

backup_production_dir() {
  log "Step 2/5: Rename production directory to backup"
  mv "$PROD_DIR" "$OLD_PROD_DIR"
  echo "Production backup created: $OLD_PROD_DIR"
}

stop_project_processes() {
  log "Step 3/5: Stop running ticket-system and ticket-system-test processes"

  # Stop process groups printed by the generated start.sh where possible.
  # Fallback to path-based matching for nodemon/vite/node child processes.
  local patterns=(
    "${WORKSPACE_DIR}/ticket-system/backend"
    "${WORKSPACE_DIR}/ticket-system/frontend"
    "${WORKSPACE_DIR}/ticket-system-test/backend"
    "${WORKSPACE_DIR}/ticket-system-test/frontend"
  )

  for pattern in "${patterns[@]}"; do
    if pgrep -f "$pattern" >/dev/null; then
      pkill -TERM -f "$pattern" || true
    fi
  done

  sleep 2

  for pattern in "${patterns[@]}"; do
    if pgrep -f "$pattern" >/dev/null; then
      pkill -KILL -f "$pattern" || true
    fi
  done

  echo "Stop commands issued."
}

copy_test_to_production() {
  log "Step 4/5: Copy ticket-system-test to ticket-system"
  mkdir -p "$PROD_DIR"

  # Copy app, runtime DB, .env, and uploads, but skip local build/dependency
  # artifacts and backup clutter. The new production directory intentionally
  # excludes .git to avoid pointing production at the test repository remote.
  tar -C "$TEST_DIR" \
    --exclude='./.git' \
    --exclude='./backend/node_modules' \
    --exclude='./frontend/node_modules' \
    --exclude='./frontend/dist' \
    --exclude='./backend/backend.log' \
    --exclude='./frontend/frontend.log' \
    --exclude='./backend/database.sqlite.backup*' \
    --exclude='./backend/database.sqlite.bak' \
    --exclude='./ticket-system' \
    -cf - . | tar -C "$PROD_DIR" -xf -

  echo "Copied test project to: $PROD_DIR"
}

write_production_start_script() {
  log "Step 5/5: Write production start.sh"
  cat > "${PROD_DIR}/start.sh" <<'EOF'
#!/bin/bash
# Start production ticket-system frontend and backend.

set -e

PROJECT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="${PROJECT_DIR}/backend"
FRONTEND_DIR="${PROJECT_DIR}/frontend"

FRONTEND_PORT=5173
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

echo "Starting ticket-system..."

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
setsid bash -c 'cd "$1" && exec env PORT="$2" npm run dev' _ "$BACKEND_DIR" "$BACKEND_PORT" > backend.log 2>&1 &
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
EOF
  chmod +x "${PROD_DIR}/start.sh"
}

start_new_production() {
  log "Start new production"
  (cd "$PROD_DIR" && ./start.sh)
}

post_switch_notes() {
  cat <<EOF

Switch completed.

Production backup:
  ${OLD_PROD_DIR}

New production:
  ${PROD_DIR}

Recommended checks:
  1. Open frontend URL printed by start.sh.
  2. Check backend health: curl http://localhost:<backend-port>/health
  3. Verify ticket count, message count, and image previews.
  4. Verify creating a ticket auto-fills customer platform version.

Rollback outline:
  1. Stop new ticket-system processes.
  2. Rename ${PROD_DIR} aside.
  3. Rename ${OLD_PROD_DIR} back to ${PROD_DIR}.
  4. Start old production.
EOF
}

main() {
  preflight
  require_execute
  confirm
  sync_cases_into_test
  backup_production_dir
  stop_project_processes
  copy_test_to_production
  write_production_start_script
  start_new_production
  post_switch_notes
}

main "$@"
