# Ticket System - 飞书客户数据集成 修改摘要

## 修改日期
2026-04-02

## 修改目的
将客户信息从本地SQLite数据库迁移到飞书文档（多维表格/电子表格），实现客户信息的统一管理和自动同步。

## 主要功能

1. **飞书文档数据源**: 支持从飞书多维表格或电子表格读取客户信息
2. **自动数据同步**: 定期从飞书同步客户数据到本地缓存
3. **智能自动填充**: 新建工单时选择客户，自动填充客户阶段、产品线、平台版本、部署区域等信息
4. **回滚支持**: 提供完整的回滚脚本和备份机制

## 文件变更

### 新增文件 (9个)

```
backend/src/services/feishuDocService.js    # 飞书文档服务
backend/src/models/customerDAO.js           # 客户数据访问对象
backend/src/routes/customers.js             # 客户管理路由
backend/scripts/sync-customers.js           # 手动同步脚本
scripts/setup-feishu-customer.sh            # 配置安装脚本
scripts/rollback.sh                         # 回滚脚本
docs/FEISHU_CUSTOMER_SETUP.md               # 详细配置指南
docs/CUSTOMER_INTEGRATION.md                # 集成文档
CHANGES.md                                  # 本文件
```

### 修改文件 (6个)

```
backend/src/models/index.js                 # 使用CustomerDAO替代Sequelize模型
backend/src/app.js                          # 添加客户路由和初始化
backend/src/routes/tickets.js               # 创建工单自动填充客户信息
frontend/src/pages/TicketList.jsx           # 从飞书获取客户列表，自动填充
backend/.env                                # 添加飞书客户数据源配置
backend/.env.example                        # 添加配置示例
```

## 备份信息

备份目录: `/home/ubuntu/.openclaw/workspace/ticket-system-backup-20260402-145233`

备份包含修改前的完整代码，可用于回滚。

## 配置方法

### 快速配置

```bash
cd /home/ubuntu/.openclaw/workspace/ticket-system
./scripts/setup-feishu-customer.sh
```

### 手动配置

1. 编辑 `backend/.env` 文件，添加：

```bash
# 选择数据源类型: bitable 或 sheet
FEISHU_CUSTOMER_DATA_SOURCE=bitable

# 多维表格配置
FEISHU_CUSTOMER_BITABLE_TOKEN=your_bitable_token
FEISHU_CUSTOMER_TABLE_ID=your_table_id

# 或电子表格配置
# FEISHU_CUSTOMER_SHEET_TOKEN=your_sheet_token
# FEISHU_CUSTOMER_SHEET_ID=0

# 缓存和同步配置
CUSTOMER_CACHE_TTL=300000
CUSTOMER_SYNC_INTERVAL=0
```

2. 安装依赖：

```bash
cd backend
npm install axios
```

3. 测试同步：

```bash
node scripts/sync-customers.js --verbose
```

4. 重启服务：

```bash
cd ..
./start.sh
```

## API变更

### 新增接口

- `GET /api/tickets/customers` - 获取客户列表（带详细信息，用于下拉选择）
- `GET /api/customers` - 获取所有客户
- `GET /api/customers/options` - 获取客户选项
- `GET /api/customers/:id` - 获取客户详情
- `POST /api/customers/sync` - 手动同步客户数据
- `GET /api/customers/status/cache` - 获取缓存状态
- `GET /api/customers/search/:name` - 搜索客户

### 修改接口

- `POST /api/tickets` - 创建工单时自动根据customerId填充客户信息
- `GET /api/tickets/:id` - 返回工单时包含customerDetail字段

## 回滚方法

### 使用回滚脚本

```bash
./scripts/rollback.sh ticket-system-backup-20260402-145233
```

### 手动回滚

1. 注释掉 `.env` 中的飞书客户配置
2. 恢复备份的模型文件
3. 重启服务

## 测试检查清单

- [ ] 客户列表能正常从飞书加载
- [ ] 选择客户后自动填充客户信息
- [ ] 创建工单时客户信息正确保存
- [ ] 手动同步接口工作正常
- [ ] 缓存状态接口返回正确
- [ ] 回滚脚本能正常工作

## 注意事项

1. **飞书权限**: 确保飞书应用有访问多维表格/电子表格的权限
2. **字段映射**: 客户表格的字段名需要符合支持的命名方式
3. **缓存机制**: 客户数据默认缓存5分钟，可通过环境变量调整
4. **错误处理**: 飞书同步失败时会使用缓存数据，保证服务可用

## 相关文档

- 详细配置指南: `docs/FEISHU_CUSTOMER_SETUP.md`
- 集成文档: `docs/CUSTOMER_INTEGRATION.md`
- 项目README: `README.md`

## 联系方式

如有问题，请参考文档或联系开发团队。
