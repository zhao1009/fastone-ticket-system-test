const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 中间件
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// 静态文件服务 - 上传的图片
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// 数据库连接
const { sequelize } = require('./models');

// 路由
const ticketRoutes = require('./routes/tickets');
const webhookRoutes = require('./routes/webhooks');
const engineerRoutes = require('./routes/engineers');
const statsRoutes = require('./routes/stats');
const configRoutes = require('./routes/configs');
const authRoutes = require('./routes/auth');
const uploadRoutes = require('./routes/upload');
const wechatRoutes = require('./routes/wechat');
const { Customer } = require('./models');

// 飞书 challenge 验证端点 - 放在最前面优先处理
app.all('/api/webhook/feishu', (req, res, next) => {
  console.log('[Challenge Debug] 收到请求:', req.method, req.url);
  console.log('[Challenge Debug] Body:', JSON.stringify(req.body, null, 2));
  
  // 处理 challenge 验证 - 支持两种格式
  // 格式1: { "challenge": "xxx" }
  // 格式2: { "header": { "challenge": "xxx" } }
  let challenge = null;
  
  if (req.body) {
    if (req.body.challenge) {
      challenge = req.body.challenge;
    } else if (req.body.header && req.body.header.challenge) {
      challenge = req.body.header.challenge;
    }
  }
  
  if (challenge) {
    console.log('[Challenge Debug] 返回 challenge:', challenge);
    return res.json({ challenge: challenge });
  }
  
  // 如果不是 challenge，继续后续处理
  next();
});

// 客户列表路由（需要在 ticketRoutes 之前注册，避免被 /:id 拦截）
app.get('/api/tickets/customers', async (req, res) => {
  try {
    const customers = await Customer.findAll({
      attributes: ['id', 'name'],
      order: [['name', 'ASC']]
    });
    res.json(customers);
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({ error: error.message });
  }
});

app.use('/api/tickets', ticketRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/webhook', wechatRoutes);
app.use('/api/engineers', engineerRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/configs', configRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 错误处理
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ error: 'Something went wrong!' });
});

// 启动服务器
async function startServer() {
  try {
    // 同步数据库模型（不强制 alter，避免 SQLite 备份问题）
    await sequelize.sync();
    console.log('Database synchronized successfully.');
    
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`API Documentation: http://localhost:${PORT}/health`);
    });
  } catch (error) {
    console.error('Unable to start server:', error);
  }
}

startServer();
