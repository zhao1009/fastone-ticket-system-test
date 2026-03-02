# 🎫 客户案例工单系统

一套全渠道客户案例工单管理系统，支持飞书、微信等 IM 工具自动收集客户问题，形成标准化工单，分配给工程师处理，并将处理结果同步回原始沟通渠道。

## 📁 项目结构

```
ticket-system/
├── backend/                 # Node.js + Express 后端
│   ├── src/
│   │   ├── app.js          # 应用入口
│   │   ├── config/         # 配置文件
│   │   ├── models/         # 数据模型
│   │   └── routes/         # API 路由
│   ├── package.json
│   └── .env.example        # 环境变量示例
├── frontend/               # React + Vite 前端
│   ├── src/
│   │   ├── pages/         # 页面组件
│   │   ├── App.jsx        # 主应用
│   │   └── main.jsx       # 入口文件
│   ├── index.html
│   └── package.json
├── schema.sql              # 数据库初始化脚本
├── PRD.md                  # 产品需求文档
└── README.md               # 本文件
```

## 🚀 快速启动

### 1. 安装依赖

```bash
# 后端
cd backend
npm install

# 前端
cd ../frontend
npm install
```

### 2. 配置环境变量

```bash
# 复制并编辑后端配置
cd backend
cp .env.example .env
# 编辑 .env 文件，配置数据库和飞书 API
```

### 3. 初始化数据库

```bash
# 使用 MySQL 客户端执行
mysql -u root -p < schema.sql
```

### 4. 启动服务

```bash
# 终端 1: 启动后端 (端口 3000)
cd backend
npm run dev

# 终端 2: 启动前端 (端口 5173)
cd frontend
npm run dev
```

访问 http://localhost:5173 查看前端界面

## 📋 核心功能

### ✅ 已实现
- [x] 飞书 Webhook 接入（接收客户消息）
- [x] 工单 CRUD（创建、查询、更新、分配）
- [x] 工程师工作台（查看工单、回复）
- [x] 回复同步回飞书
- [x] Admin 后台（工程师管理）
- [x] 数据看板（统计图表）
- [x] 数据库模型（tickets, messages, engineers, customers）

### 📅 待实现
- [ ] 微信/钉钉渠道接入
- [ ] 知识库模块
- [ ] SLA 监控告警
- [ ] 邮件通知
- [ ] 快捷回复模板
- [ ] 用户认证/权限

## 🔧 技术栈

| 层级 | 技术 |
|------|------|
| 后端 | Node.js 18+, Express 4, Sequelize ORM |
| 前端 | React 18, Vite 5, Ant Design 5, React Router 6 |
| 数据库 | MySQL 8.0 |
| 状态管理 | Zustand |
| HTTP 客户端 | Axios |

## 🌐 API 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/tickets | 获取工单列表 |
| GET | /api/tickets/:id | 获取工单详情 |
| POST | /api/tickets | 创建工单 |
| PUT | /api/tickets/:id/assign | 分配工单 |
| POST | /api/tickets/:id/reply | 回复工单 |
| PUT | /api/tickets/:id/status | 更新状态 |
| POST | /api/webhook/feishu | 飞书 Webhook |
| GET | /api/engineers | 工程师列表 |
| GET | /api/stats/summary | 统计数据 |

## 🔐 飞书配置

1. 登录 [飞书开放平台](https://open.feishu.cn/)
2. 创建企业自建应用
3. 获取 App ID 和 App Secret
4. 配置事件订阅（接收消息）
5. 配置机器人权限（发送消息）
6. 将信息填入 backend/.env

## 📦 Docker 部署（待实现）

```bash
docker-compose up -d
```

## 📝 开发日志

- 2026-03-02: 项目初始化，完成核心功能 Demo

---

**License**: MIT  
**Author**: Ticket System Team
