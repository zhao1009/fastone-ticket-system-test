# Fastone Ticket System

一个功能完善的工单管理系统，支持用户提交工单、管理员处理工单、企业微信通知等功能。

## 功能特性

- 🔐 **用户认证**：支持用户注册、登录、密码找回
- 📝 **工单管理**：创建、查看、更新工单状态
- 📊 **数据统计**：仪表盘展示工单统计信息
- 🔔 **企业微信通知**：工单状态变更自动通知
- 📱 **响应式设计**：支持移动端访问
- 🛡️ **权限控制**：区分普通用户和管理员权限

## 技术栈

### 后端
- Node.js + Express
- SQLite 数据库
- JWT 认证
- RESTful API

### 前端
- React 18
- Vite 构建工具
- Tailwind CSS
- React Router

## 快速开始

### 环境要求
- Node.js >= 16
- npm >= 8

### 安装步骤

1. 克隆仓库
```bash
git clone https://github.com/zhao1009/fastone-ticket-system.git
cd fastone-ticket-system
```

2. 安装后端依赖
```bash
cd backend
npm install
```

3. 配置环境变量
```bash
cp .env.example .env
# 编辑 .env 文件，配置数据库、JWT 密钥、企业微信等
```

4. 初始化数据库
```bash
npm run init-db
```

5. 启动后端服务
```bash
npm start
```

6. 安装前端依赖
```bash
cd ../frontend
npm install
```

7. 启动前端开发服务器
```bash
npm run dev
```

8. 访问应用
打开浏览器访问 http://localhost:5173

## 项目结构

```
ticket-system/
├── backend/                 # 后端代码
│   ├── src/
│   │   ├── config/         # 配置文件
│   │   ├── models/         # 数据模型
│   │   ├── routes/         # API 路由
│   │   ├── middleware/     # 中间件
│   │   └── utils/          # 工具函数
│   ├── scripts/            # 脚本文件
│   └── uploads/            # 上传文件目录
├── frontend/               # 前端代码
│   ├── src/
│   │   ├── components/     # 组件
│   │   ├── pages/          # 页面
│   │   └── utils/          # 工具函数
│   └── public/             # 静态资源
└── README.md
```

## API 文档

### 认证相关
- `POST /api/auth/register` - 用户注册
- `POST /api/auth/login` - 用户登录
- `POST /api/auth/logout` - 用户登出

### 工单相关
- `GET /api/tickets` - 获取工单列表
- `POST /api/tickets` - 创建工单
- `GET /api/tickets/:id` - 获取工单详情
- `PUT /api/tickets/:id` - 更新工单
- `DELETE /api/tickets/:id` - 删除工单

### 统计相关
- `GET /api/stats` - 获取统计数据

## 配置说明

### 企业微信配置
在 `.env` 文件中配置以下参数：
```env
WECHAT_CORP_ID=your_corp_id
WECHAT_AGENT_ID=your_agent_id
WECHAT_SECRET=your_secret
```

### 数据库配置
默认使用 SQLite，配置：
```env
DB_PATH=./database.sqlite
```

## 部署

### 生产环境构建

1. 构建前端
```bash
cd frontend
npm run build
```

2. 配置生产环境变量
```bash
cd ../backend
cp .env.example .env.production
# 编辑 .env.production
```

3. 使用 PM2 启动服务
```bash
npm install -g pm2
pm2 start src/index.js --name ticket-system
```

## 贡献指南

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建 Pull Request

## 许可证

[MIT](LICENSE)

## 联系方式

如有问题或建议，欢迎提交 Issue 或联系维护者。
