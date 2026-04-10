#!/bin/bash
# ============================================
# Ticket System - 安装验证脚本
# ============================================

set -e

WORKSPACE_DIR="/home/ubuntu/.openclaw/workspace"
PROJECT_DIR="${WORKSPACE_DIR}/ticket-system"
BACKEND_DIR="${PROJECT_DIR}/backend"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo "========================================"
echo "Ticket System - 安装验证"
echo "========================================"
echo ""

cd "${PROJECT_DIR}"

ERRORS=0
WARNINGS=0

# 检查文件是否存在
check_file() {
    if [ -f "$1" ]; then
        echo -e "${GREEN}✓${NC} $2"
        return 0
    else
        echo -e "${RED}✗${NC} $2 (文件不存在: $1)"
        ((ERRORS++))
        return 1
    fi
}

# 检查目录是否存在
check_dir() {
    if [ -d "$1" ]; then
        echo -e "${GREEN}✓${NC} $2"
        return 0
    else
        echo -e "${RED}✗${NC} $2 (目录不存在: $1)"
        ((ERRORS++))
        return 1
    fi
}

echo "${BLUE}检查文件结构...${NC}"
echo ""

check_file "${BACKEND_DIR}/src/services/feishuDocService.js" "飞书文档服务"
check_file "${BACKEND_DIR}/src/models/customerDAO.js" "客户DAO"
check_file "${BACKEND_DIR}/src/routes/customers.js" "客户路由"
check_file "${BACKEND_DIR}/scripts/sync-customers.js" "同步脚本"
check_file "${PROJECT_DIR}/scripts/setup-feishu-customer.sh" "配置脚本"
check_file "${PROJECT_DIR}/scripts/rollback.sh" "回滚脚本"
check_file "${PROJECT_DIR}/docs/FEISHU_CUSTOMER_SETUP.md" "配置指南"
check_file "${PROJECT_DIR}/docs/CUSTOMER_INTEGRATION.md" "集成文档"
check_file "${PROJECT_DIR}/CHANGES.md" "变更记录"

echo ""
echo "${BLUE}检查修改的文件...${NC}"
echo ""

check_file "${BACKEND_DIR}/src/models/index.js" "模型索引"
check_file "${BACKEND_DIR}/src/app.js" "应用入口"
check_file "${BACKEND_DIR}/src/routes/tickets.js" "工单路由"
check_file "${PROJECT_DIR}/frontend/src/pages/TicketList.jsx" "前端页面"

echo ""
echo "${BLUE}检查环境变量配置...${NC}"
echo ""

if [ -f "${BACKEND_DIR}/.env" ]; then
    if grep -q "FEISHU_CUSTOMER_DATA_SOURCE" "${BACKEND_DIR}/.env"; then
        echo -e "${GREEN}✓${NC} 飞书客户数据源配置已存在"
        grep "FEISHU_CUSTOMER_DATA_SOURCE" "${BACKEND_DIR}/.env"
    else
        echo -e "${YELLOW}⚠${NC} 飞书客户数据源配置未设置"
        ((WARNINGS++))
    fi
    
    if grep -q "FEISHU_APP_ID" "${BACKEND_DIR}/.env"; then
        echo -e "${GREEN}✓${NC} 飞书应用配置已存在"
    else
        echo -e "${YELLOW}⚠${NC} 飞书应用配置未设置"
        ((WARNINGS++))
    fi
else
    echo -e "${RED}✗${NC} .env 文件不存在"
    ((ERRORS++))
fi

echo ""
echo "${BLUE}检查备份...${NC}"
echo ""

BACKUP_COUNT=$(ls -1 "${WORKSPACE_DIR}" | grep "ticket-system-backup-" | wc -l)
if [ $BACKUP_COUNT -gt 0 ]; then
    echo -e "${GREEN}✓${NC} 找到 ${BACKUP_COUNT} 个备份"
    ls -1 "${WORKSPACE_DIR}" | grep "ticket-system-backup-" | tail -3
else
    echo -e "${YELLOW}⚠${NC} 未找到备份"
    ((WARNINGS++))
fi

echo ""
echo "${BLUE}检查依赖...${NC}"
echo ""

cd "${BACKEND_DIR}"
if npm list axios > /dev/null 2>&1; then
    echo -e "${GREEN}✓${NC} axios 已安装"
else
    echo -e "${YELLOW}⚠${NC} axios 未安装 (运行: npm install axios)"
    ((WARNINGS++))
fi

echo ""
echo "========================================"
if [ $ERRORS -eq 0 ]; then
    echo -e "${GREEN}验证通过!${NC}"
    echo ""
    echo "错误: $ERRORS"
    echo "警告: $WARNINGS"
    echo ""
    echo "下一步:"
    echo "  1. 配置飞书客户数据源: ./scripts/setup-feishu-customer.sh"
    echo "  2. 或手动编辑 backend/.env 文件"
    echo "  3. 测试同步: cd backend && node scripts/sync-customers.js"
    echo "  4. 启动服务: ./start.sh"
else
    echo -e "${RED}验证失败!${NC}"
    echo ""
    echo "错误: $ERRORS"
    echo "警告: $WARNINGS"
    echo ""
    echo "请检查上述错误并修复"
fi
echo "========================================"

exit $ERRORS
