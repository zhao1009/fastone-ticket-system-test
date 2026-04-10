# 工单管理系统 (Ticket System)

一个基于 React + Express + SQLite 的工单管理系统，支持客户管理、工单处理、飞书文档同步等功能。

## 功能特性

- 👥 **客户管理** - 支持从飞书文档同步客户数据，手动添加客户
- 📊 **工单管理** - 创建、分配、处理、跟踪工单
- 📈 **数据统计** - 仪表盘展示客户和工单统计信息
- 🔗 **飞书集成** - 自动从飞书多维表格/电子表格同步客户数据
- 📱 **响应式设计** - 基于 Ant Design 的现代化 UI
- 🔐 **权限控制** - 工程师/管理员角色区分

## 技术栈

### 后端
- Node.js + Express
- SQLite 数据库 (Sequelize ORM)
- RESTful API

### 前端
- React 18
- Vite 构建工具
- Ant Design UI 组件库
- React Router
- Axios

## 项目结构

```
ticket-system-test/
├── backend/                 # 后端服务
│   ├── src/
│   │   ├── config/         # 数据库配置
│   │   ├── models/         # 数据模型 (Customer, Engineer 等)
│   │   ├── routes/         # API 路由
│   │   ├── services/       # 业务逻辑 (飞书同步等)
│   │   └── app.js          # 应用入口
│   ├── scripts/            # 数据库脚本
│   └── .env.example        # 环境变量示例
├── frontend/               # 前端应用
│   ├── src/
│   │   ├── pages/          # 页面组件
│   │   ├── components/     # 通用组件
│   │   └── utils/          # 工具函数
│   └── package.json
├── schema.sql              # 数据库表结构
├── start.sh                # 启动脚本
└── README.md
```

## 快速开始

### 环境要求
- Node.js >= 16
- npm >= 8

### 安装步骤

1. **克隆/进入项目目录**
```bash
cd ticket-system-test
```

2. **安装后端依赖**
```bash
cd backend
npm install
```

3. **配置环境变量**
```bash
cp .env.example .env
# 编辑 .env 文件，配置飞书 API 等参数
```

4. **启动后端服务**
```bash
npm start
# 或开发模式
npm run dev
```

5. **安装前端依赖并启动**
```bash
cd ../frontend
npm install
npm run dev
```

6. **访问应用**
- 前端：http://localhost:5173
- 后端 API：http://localhost:3000
- 健康检查：http://localhost:3000/health

## 配置说明

### 飞书客户数据同步配置

在 `backend/.env` 文件中配置：

```env
# 飞书 API 凭证
FEISHU_APP_ID=your_app_id
FEISHU_APP_SECRET=your_app_secret

# 客户数据源配置
FEISHU_CUSTOMER_DATA_SOURCE=bitable  # 或 'sheet'
FEISHU_CUSTOMER_BITABLE_TOKEN=your_bitable_token
FEISHU_CUSTOMER_TABLE_ID=your_table_id

# 或者使用电子表格
# FEISHU_CUSTOMER_SHEET_TOKEN=your_sheet_token
# FEISHU_CUSTOMER_SHEET_ID=0
```

### 数据库配置

默认使用 SQLite，数据存储在 `backend/database.sqlite`

## API 接口

### 客户管理
| 接口 | 方法 | 描述 |
|------|------|------|
| `/api/customers` | GET | 获取客户列表 |
| `/api/customers` | POST | 创建客户 |
| `/api/customers/:id` | PUT | 更新客户 |
| `/api/customers/:id` | DELETE | 删除客户 |
| `/api/customers/sync` | POST | 从飞书同步客户数据 |
| `/api/customers/stats/summary` | GET | 获取客户统计 |

### 工程师管理
| 接口 | 方法 | 描述 |
|------|------|------|
| `/api/engineers` | GET | 获取工程师列表 |
| `/api/engineers` | POST | 创建工程师 |
| `/api/engineers/:id` | PUT | 更新工程师 |
| `/api/engineers/:id` | DELETE | 删除工程师 |
| `/api/engineers/:id/password` | PUT | 修改密码 |

### 系统配置
| 接口 | 方法 | 描述 |
|------|------|------|
| `/api/configs` | GET | 获取所有配置 |
| `/api/configs` | POST | 添加配置项 |
| `/api/configs/:id` | DELETE | 删除配置 |

## 数据库表结构

### 主要数据表

| 表名 | 描述 |
|------|------|
| `customers` | 客户信息表 |
| `engineers` | 工程师表 |
| `tickets` | 工单表 |
| `messages` | 消息记录表 |
| `comments` | 内部备注表 |
| `configs` | 系统配置表 |
| `operation_logs` | 操作日志表 |

### Customer 表字段

| 字段 | 类型 | 描述 |
|------|------|------|
| id | STRING | 客户唯一 ID |
| name | STRING | 客户名称 |
| deployId | STRING | 部署 ID |
| productLines | STRING | 产品线 |
| cloudVendor | STRING | 云厂商 |
| deployRegion | STRING | 部署区域 |
| currentVersion | STRING | 当前版本 |
| priceVersion | STRING | 价格版本 |
| industry | STRING | 行业 |
| stage | ENUM | 客户阶段 |
| slaLevel | ENUM | SLA 等级 |
| envStatus | STRING | 环境状态 |
| envType | STRING | 环境类型 |
| envCreateTime | DATE | 环境创建时间 |
| licenseStatus | STRING | License 状态 |
| licenseExpireDate | DATE | License 到期日 |
| sales | STRING | 销售 |
| techSupport | STRING | 技术支持 |
| status | ENUM | 状态 |
| source | ENUM | 数据来源 |

## 功能模块

### 客户管理页面
- 客户列表展示（支持自定义列显示）
- 添加/编辑/删除客户
- 从飞书文档同步客户数据
- 客户统计信息展示
- 列显示设置（持久化保存）

### 工程师管理页面
- 工程师列表管理
- 角色权限管理
- 密码修改

### 系统配置页面
- 客户阶段配置
- 产品线配置
- 平台版本配置
- 部署区域配置

## 开发指南

### 添加新的 API 接口

1. 在 `backend/src/routes/` 下创建路由文件
2. 在 `backend/src/app.js` 中注册路由
3. 在 `backend/src/models/` 下定义数据模型（如需要）

### 添加新的前端页面

1. 在 `frontend/src/pages/` 下创建页面组件
2. 配置路由（如需要）
3. 使用 Ant Design 组件构建 UI

## 故障排查

### 飞书同步失败
1. 检查 `FEISHU_APP_ID` 和 `FEISHU_APP_SECRET` 是否正确
2. 确认飞书文档 token 配置正确
3. 查看后端日志：`backend/logs/`

### 前端无法连接后端
1. 确认后端服务已启动（端口 3000）
2. 检查 `frontend/vite.config.js` 中的代理配置
3. 清除浏览器缓存后重试

## 维护脚本

```bash
# 数据库备份
sqlite3 backend/database.sqlite ".backup 'backup.db'"

# 重置数据库
rm backend/database.sqlite
npm start  # 自动重新创建
```

## 更新日志

### v1.0.0
- 初始版本发布
- 客户管理功能
- 飞书文档同步
- 工程师管理
- 系统配置管理
- 列显示自定义设置

## 许可证

MIT

## 联系方式

如有问题或建议，请提交 Issue 或联系维护团队。
