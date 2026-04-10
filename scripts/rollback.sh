#!/bin/bash
# ============================================
# Ticket System - 回滚脚本
# ============================================
# 用法: ./scripts/rollback.sh [备份目录名]
# 示例: ./scripts/rollback.sh ticket-system-backup-20260402-145233

set -e

WORKSPACE_DIR="/home/ubuntu/.openclaw/workspace"
BACKUP_BASE="${WORKSPACE_DIR}"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 显示帮助
show_help() {
    echo "用法: $0 [备份目录名]"
    echo ""
    echo "可用的备份:"
    ls -1 ${BACKUP_BASE} | grep "ticket-system-backup-" | tail -5
    echo ""
    echo "示例:"
    echo "  $0 ticket-system-backup-20260402-145233"
}

# 检查参数
if [ $# -eq 0 ]; then
    echo -e "${YELLOW}错误: 请指定备份目录名${NC}"
    show_help
    exit 1
fi

BACKUP_NAME="$1"
BACKUP_DIR="${BACKUP_BASE}/${BACKUP_NAME}"
TARGET_DIR="${WORKSPACE_DIR}/ticket-system"

# 检查备份目录是否存在
if [ ! -d "$BACKUP_DIR" ]; then
    echo -e "${RED}错误: 备份目录不存在: ${BACKUP_DIR}${NC}"
    show_help
    exit 1
fi

echo "========================================"
echo "Ticket System - 回滚工具"
echo "========================================"
echo ""
echo "备份来源: ${BACKUP_DIR}"
echo "目标目录: ${TARGET_DIR}"
echo ""

# 确认提示
read -p "确定要回滚吗? 这将覆盖当前代码! (yes/no): " confirm
if [ "$confirm" != "yes" ]; then
    echo -e "${YELLOW}已取消回滚${NC}"
    exit 0
fi

# 创建当前状态的备份（以防万一）
CURRENT_BACKUP="ticket-system-backup-$(date +%Y%m%d-%H%M%S)-pre-rollback"
echo ""
echo "创建当前状态备份: ${CURRENT_BACKUP}"
cp -r "${TARGET_DIR}" "${BACKUP_BASE}/${CURRENT_BACKUP}"
echo -e "${GREEN}✓ 当前状态已备份${NC}"

# 停止服务
echo ""
echo "停止服务..."
if pgrep -f "node.*ticket-system/backend" > /dev/null; then
    pkill -f "node.*ticket-system/backend" || true
    sleep 2
    echo -e "${GREEN}✓ 服务已停止${NC}"
else
    echo "服务未运行"
fi

# 执行回滚
echo ""
echo "执行回滚..."

# 保留上传的文件和数据库
if [ -d "${TARGET_DIR}/backend/uploads" ]; then
    mkdir -p /tmp/ticket-system-rollback-tmp
    cp -r "${TARGET_DIR}/backend/uploads" /tmp/ticket-system-rollback-tmp/
    echo "  - 已保存上传的文件"
fi

if [ -f "${TARGET_DIR}/backend/database.sqlite" ]; then
    cp "${TARGET_DIR}/backend/database.sqlite" /tmp/ticket-system-rollback-tmp/
    echo "  - 已保存数据库"
fi

# 删除当前代码
rm -rf "${TARGET_DIR}"

# 恢复备份
cp -r "${BACKUP_DIR}" "${TARGET_DIR}"
echo -e "${GREEN}✓ 代码已恢复${NC}"

# 恢复上传的文件和数据库
if [ -d "/tmp/ticket-system-rollback-tmp/uploads" ]; then
    cp -r /tmp/ticket-system-rollback-tmp/uploads "${TARGET_DIR}/backend/"
    echo "  - 已恢复上传的文件"
fi

if [ -f "/tmp/ticket-system-rollback-tmp/database.sqlite" ]; then
    cp /tmp/ticket-system-rollback-tmp/database.sqlite "${TARGET_DIR}/backend/"
    echo "  - 已恢复数据库"
fi

# 清理临时文件
rm -rf /tmp/ticket-system-rollback-tmp

# 安装依赖
echo ""
echo "安装依赖..."
cd "${TARGET_DIR}/backend" && npm install
cd "${TARGET_DIR}/frontend" && npm install
echo -e "${GREEN}✓ 依赖安装完成${NC}"

echo ""
echo "========================================"
echo -e "${GREEN}回滚完成!${NC}"
echo "========================================"
echo ""
echo "当前状态备份: ${CURRENT_BACKUP}"
echo ""
echo "如需启动服务，请运行:"
echo "  cd ${TARGET_DIR} && ./start.sh"
echo ""
