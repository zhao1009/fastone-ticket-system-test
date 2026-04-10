#!/bin/bash
# ============================================
# Ticket System - 飞书客户数据源配置脚本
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
echo "Ticket System - 飞书客户数据源配置"
echo "========================================"
echo ""

# 检查目录
cd "${PROJECT_DIR}"

echo -e "${BLUE}步骤 1/5: 检查项目结构...${NC}"
if [ ! -d "${BACKEND_DIR}/src/services" ]; then
    echo -e "${RED}错误: 项目结构不完整${NC}"
    exit 1
fi
echo -e "${GREEN}✓ 项目结构正常${NC}"
echo ""

# 检查依赖
echo -e "${BLUE}步骤 2/5: 检查依赖...${NC}"
cd "${BACKEND_DIR}"
if ! npm list axios > /dev/null 2>&1; then
    echo "安装 axios..."
    npm install axios
fi
echo -e "${GREEN}✓ 依赖检查完成${NC}"
echo ""

# 配置环境变量
echo -e "${BLUE}步骤 3/5: 配置环境变量...${NC}"
ENV_FILE="${BACKEND_DIR}/.env"

if [ ! -f "$ENV_FILE" ]; then
    echo -e "${YELLOW}警告: .env 文件不存在，从示例创建${NC}"
    cp "${BACKEND_DIR}/.env.example" "$ENV_FILE"
fi

# 检查是否已配置飞书客户数据源
if grep -q "FEISHU_CUSTOMER_DATA_SOURCE" "$ENV_FILE"; then
    echo -e "${GREEN}✓ 飞书客户数据源配置已存在${NC}"
else
    echo -e "${YELLOW}需要配置飞书客户数据源${NC}"
    echo ""
    echo "请选择数据源类型:"
    echo "  1) 多维表格 (推荐)"
    echo "  2) 电子表格"
    read -p "请输入选项 (1/2): " source_type
    
    echo "" >> "$ENV_FILE"
    echo "# ============================================" >> "$ENV_FILE"
    echo "# 飞书客户数据源配置" >> "$ENV_FILE"
    echo "# ============================================" >> "$ENV_FILE"
    
    if [ "$source_type" = "1" ]; then
        echo "" >> "$ENV_FILE"
        echo "FEISHU_CUSTOMER_DATA_SOURCE=bitable" >> "$ENV_FILE"
        read -p "请输入多维表格 Token (从URL中获取): " bitable_token
        read -p "请输入表格 ID (从URL中获取): " table_id
        echo "FEISHU_CUSTOMER_BITABLE_TOKEN=${bitable_token}" >> "$ENV_FILE"
        echo "FEISHU_CUSTOMER_TABLE_ID=${table_id}" >> "$ENV_FILE"
    else
        echo "" >> "$ENV_FILE"
        echo "FEISHU_CUSTOMER_DATA_SOURCE=sheet" >> "$ENV_FILE"
        read -p "请输入电子表格 Token (从URL中获取): " sheet_token
        read -p "请输入工作表 ID (通常是0): " sheet_id
        echo "FEISHU_CUSTOMER_SHEET_TOKEN=${sheet_token}" >> "$ENV_FILE"
        echo "FEISHU_CUSTOMER_SHEET_ID=${sheet_id:-0}" >> "$ENV_FILE"
    fi
    
    echo "" >> "$ENV_FILE"
    echo "# 客户数据缓存时间 (毫秒，默认5分钟)" >> "$ENV_FILE"
    echo "CUSTOMER_CACHE_TTL=300000" >> "$ENV_FILE"
    echo "" >> "$ENV_FILE"
    echo "# 自动同步间隔 (毫秒，设为0则关闭自动同步)" >> "$ENV_FILE"
    echo "CUSTOMER_SYNC_INTERVAL=0" >> "$ENV_FILE"
    
    echo -e "${GREEN}✓ 环境变量配置完成${NC}"
fi
echo ""

# 测试连接
echo -e "${BLUE}步骤 4/5: 测试飞书连接...${NC}"
cd "${BACKEND_DIR}"
node scripts/sync-customers.js --check 2>/dev/null || {
    echo -e "${YELLOW}警告: 连接测试失败，请检查配置${NC}"
    echo "可以稍后手动运行: node scripts/sync-customers.js"
}
echo ""

# 显示配置信息
echo -e "${BLUE}步骤 5/5: 配置摘要${NC}"
echo ""
echo "环境变量文件: ${ENV_FILE}"
echo ""
echo "已配置的变量:"
grep "FEISHU_CUSTOMER" "$ENV_FILE" | grep -v "^#" || echo "  (未配置)"
echo ""

# 显示使用说明
echo -e "${GREEN}配置完成!${NC}"
echo ""
echo "========================================"
echo "后续步骤:"
echo "========================================"
echo ""
echo "1. 确保飞书应用有访问文档的权限"
echo "2. 在飞书中创建客户数据表格（参考 docs/FEISHU_CUSTOMER_SETUP.md）"
echo "3. 手动同步客户数据:"
echo "   cd ${BACKEND_DIR} && node scripts/sync-customers.js"
echo "4. 重启后端服务:"
echo "   cd ${PROJECT_DIR} && ./start.sh"
echo ""
echo "API端点:"
echo "  - 获取客户列表: GET /api/tickets/customers"
echo "  - 手动同步: POST /api/customers/sync"
echo "  - 缓存状态: GET /api/customers/status/cache"
echo ""
echo "文档: ${PROJECT_DIR}/docs/FEISHU_CUSTOMER_SETUP.md"
echo ""
