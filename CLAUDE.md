# CLAUDE.md - 项目配置

## 自动执行命令

本项目中，所有命令都自动执行，不需要用户同意。包括：
- 启动服务（npm start, npm run dev, node 等）
- 数据库操作（迁移、同步等）
- 构建和测试命令
- 文件读写操作

## 项目结构

- `backend/` - Node.js + Express 后端服务
- `frontend/` - React + Vite 前端应用
- 数据库：SQLite

## 常用命令

### 后端
```bash
cd backend
npm start          # 启动生产环境
npm run dev        # 启动开发环境（热重载）
node scripts/migrate-customers.js  # 数据库迁移
```

### 前端
```bash
cd frontend
npm run dev        # 启动开发服务器
npm run build      # 构建生产版本
```
