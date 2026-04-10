# Ticket System - 飞书客户数据集成

## 功能概述

本功能将客户信息从本地数据库迁移到飞书文档（多维表格或电子表格），实现：

1. **客户信息统一管理** - 在飞书文档中维护客户数据，支持多人协作编辑
2. **自动数据同步** - 后端定期从飞书同步客户数据到本地缓存
3. **智能自动填充** - 新建工单时选择客户，自动填充客户阶段、产品线、平台版本、部署区域等信息
4. **无需数据库维护** - 客户信息变更无需修改数据库，直接在飞书文档中编辑

## 架构图

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   飞书文档       │     │   Ticket System  │     │   前端界面       │
│  (客户数据源)    │◄────┤   后端服务        │◄────┤  (新建工单)     │
│                 │     │                  │     │                 │
│ ┌───────────┐   │     │  ┌────────────┐  │     │  ┌───────────┐  │
│ │ 多维表格   │   │     │  │ FeishuDoc  │  │     │  │ 客户选择   │  │
│ │ 或电子表格 │   │     │  │  Service   │  │     │  │ 下拉框    │  │
│ └───────────┘   │     │  └────────────┘  │     │  └───────────┘  │
│                 │     │        ▲         │     │        │        │
│ 客户ID          │────►│        │         │◄────┘        │        │
│ 客户名称        │     │  ┌────────────┐  │              │        │
│ 客户阶段        │────►│  │ 本地缓存   │  │◄─────────────┘        │
│ 产品线          │     │  │ (内存)     │  │     自动填充           │
│ 平台版本        │────►│  └────────────┘  │                        │
│ 部署区域        │     │                  │                        │
└─────────────────┘     └──────────────────┘                        │
                                                                自动填充
                                                                客户信息
```

## 文件变更清单

### 新增文件

| 文件路径 | 说明 |
|---------|------|
| `backend/src/services/feishuDocService.js` | 飞书文档服务，处理数据同步 |
| `backend/src/models/customerDAO.js` | 客户数据访问对象，替代Sequelize模型 |
| `backend/src/routes/customers.js` | 客户管理API路由 |
| `backend/scripts/sync-customers.js` | 手动同步脚本 |
| `scripts/setup-feishu-customer.sh` | 配置安装脚本 |
| `scripts/rollback.sh` | 回滚脚本 |
| `docs/FEISHU_CUSTOMER_SETUP.md` | 详细配置指南 |
| `docs/CUSTOMER_INTEGRATION.md` | 本文档 |

### 修改文件

| 文件路径 | 变更说明 |
|---------|---------|
| `backend/src/models/index.js` | 使用CustomerDAO替代Sequelize Customer模型 |
| `backend/src/app.js` | 添加客户路由、初始化飞书服务、自动同步任务 |
| `backend/src/routes/tickets.js` | 创建工单时自动填充客户信息 |
| `frontend/src/pages/TicketList.jsx` | 从飞书获取客户列表，选择客户自动填充 |
| `backend/.env` | 添加飞书客户数据源配置 |
| `backend/.env.example` | 添加配置示例 |

## 快速开始

### 1. 运行配置脚本

```bash
cd /home/ubuntu/.openclaw/workspace/ticket-system
./scripts/setup-feishu-customer.sh
```

### 2. 在飞书中创建客户数据表

参考 `docs/FEISHU_CUSTOMER_SETUP.md` 创建多维表格或电子表格。

### 3. 手动同步测试

```bash
cd backend
node scripts/sync-customers.js --verbose
```

### 4. 重启服务

```bash
./start.sh
```

## 回滚方案

如果需要恢复到使用本地数据库客户表：

### 方法1: 使用回滚脚本

```bash
# 查看可用备份
ls -1 /home/ubuntu/.openclaw/workspace/ | grep "ticket-system-backup-"

# 执行回滚
./scripts/rollback.sh ticket-system-backup-20260402-145233
```

### 方法2: 手动回滚

1. 修改 `.env` 文件，注释掉飞书客户相关配置：
   ```bash
   # FEISHU_CUSTOMER_DATA_SOURCE=bitable
   # FEISHU_CUSTOMER_BITABLE_TOKEN=xxx
   # FEISHU_CUSTOMER_TABLE_ID=xxx
   ```

2. 恢复原始模型文件：
   ```bash
   cp /home/ubuntu/.openclaw/workspace/ticket-system-backup-*/backend/src/models/index.js \
      /home/ubuntu/.openclaw/workspace/ticket-system/backend/src/models/index.js
   ```

3. 重启服务

## API变更

### 新增接口

| 方法 | 路径 | 说明 |
|-----|------|------|
| GET | `/api/tickets/customers` | 获取客户列表（带详细信息） |
| GET | `/api/customers` | 获取所有客户 |
| GET | `/api/customers/options` | 获取客户选项（用于下拉选择） |
| GET | `/api/customers/:id` | 获取客户详情 |
| POST | `/api/customers/sync` | 手动同步客户数据 |
| GET | `/api/customers/status/cache` | 获取缓存状态 |
| GET | `/api/customers/search/:name` | 搜索客户 |

### 修改接口

| 方法 | 路径 | 变更说明 |
|-----|------|---------|
| POST | `/api/tickets` | 创建工单时自动填充客户信息 |
| GET | `/api/tickets/:id` | 返回工单时包含客户详情 |

## 配置选项

### 环境变量

| 变量名 | 默认值 | 说明 |
|-------|--------|------|
| `FEISHU_CUSTOMER_DATA_SOURCE` | `bitable` | 数据源类型: `bitable` 或 `sheet` |
| `FEISHU_CUSTOMER_BITABLE_TOKEN` | - | 多维表格Token |
| `FEISHU_CUSTOMER_TABLE_ID` | - | 多维表格ID |
| `FEISHU_CUSTOMER_SHEET_TOKEN` | - | 电子表格Token |
| `FEISHU_CUSTOMER_SHEET_ID` | `0` | 电子表格工作表ID |
| `CUSTOMER_CACHE_TTL` | `300000` | 缓存有效期（毫秒） |
| `CUSTOMER_SYNC_INTERVAL` | `0` | 自动同步间隔（毫秒，0表示关闭） |

### 示例配置

```bash
# 使用多维表格
FEISHU_CUSTOMER_DATA_SOURCE=bitable
FEISHU_CUSTOMER_BITABLE_TOKEN=AbCdEfGh
FEISHU_CUSTOMER_TABLE_ID=IjKlMnOp

# 使用电子表格
# FEISHU_CUSTOMER_DATA_SOURCE=sheet
# FEISHU_CUSTOMER_SHEET_TOKEN=AbCdEfGh
# FEISHU_CUSTOMER_SHEET_ID=0

# 缓存和同步配置
CUSTOMER_CACHE_TTL=300000        # 5分钟
CUSTOMER_SYNC_INTERVAL=600000    # 10分钟自动同步
```

## 故障排查

### 常见问题

#### Q: 客户列表为空
A: 
1. 检查 `.env` 配置是否正确
2. 确认飞书应用有访问文档的权限
3. 运行 `node scripts/sync-customers.js --verbose` 查看详细错误

#### Q: 自动填充不工作
A:
1. 确认客户数据包含 `stage`, `productLines`, `platformVersion`, `deployRegion` 字段
2. 检查字段名是否符合支持的命名方式
3. 查看浏览器控制台是否有JavaScript错误

#### Q: 同步失败
A:
1. 检查飞书应用凭证是否过期
2. 确认文档URL是否正确
3. 检查网络连接
4. 查看后端日志

### 调试命令

```bash
# 检查缓存状态
cd backend
node scripts/sync-customers.js --check

# 强制同步并显示详细信息
node scripts/sync-customers.js --verbose

# 测试API
curl http://localhost:3000/api/customers/status/cache
curl http://localhost:3000/api/tickets/customers
```

## 数据格式

### 客户数据结构

```typescript
interface Customer {
  id: string;              // 客户唯一标识
  name: string;            // 客户名称
  industry?: string;       // 所属行业
  stage: 'POC' | 'pilot' | 'promotion' | 'mature' | 'renewal';
  contactName?: string;    // 联系人姓名
  contactPhone?: string;   // 联系电话
  contactEmail?: string;   // 联系邮箱
  deployRegion?: string;   // 部署区域
  platformVersion?: string;// 平台版本
  productLines?: string[]; // 产品线列表
  feishuUserId?: string;   // 飞书用户ID
  slaLevel?: string;       // SLA等级
  status?: 'active' | 'inactive';
  remark?: string;         // 备注
}
```

## 性能考虑

1. **缓存机制**: 客户数据缓存在内存中，默认5分钟过期
2. **自动同步**: 可配置自动同步间隔，减少手动操作
3. **懒加载**: 只在需要时从飞书获取数据
4. **增量更新**: 全量替换缓存，保证数据一致性

## 安全考虑

1. **凭证安全**: 飞书AppID和Secret存储在环境变量中
2. **访问控制**: 客户数据只读，不通过API修改飞书文档
3. **数据隔离**: 每个请求使用独立的缓存副本
4. **错误处理**: 同步失败时使用缓存数据，保证服务可用性

## 未来扩展

1. **增量同步**: 支持基于时间戳的增量更新
2. **多数据源**: 支持多个飞书文档作为数据源
3. **Webhook同步**: 飞书文档变更时主动通知系统
4. **数据校验**: 自动校验客户数据格式
5. **导入导出**: 支持从Excel导入客户数据到飞书

## 技术支持

如有问题，请参考：
- 详细配置指南: `docs/FEISHU_CUSTOMER_SETUP.md`
- 飞书开放平台文档: https://open.feishu.cn/
- 项目README: `README.md`
