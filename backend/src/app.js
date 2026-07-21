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
const { sequelize, Customer } = require('./models');
const feishuDocService = require('./services/feishuDocService');

// 路由
const ticketRoutes = require('./routes/tickets');
const webhookRoutes = require('./routes/webhooks');
const engineerRoutes = require('./routes/engineers');
const statsRoutes = require('./routes/stats');
const configRoutes = require('./routes/configs');
const authRoutes = require('./routes/auth');
const uploadRoutes = require('./routes/upload');
const wechatRoutes = require('./routes/wechat');
const customerRoutes = require('./routes/customers');
const externalCaseRoutes = require('./routes/externalCases');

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

// 客户列表路由（用于新建工单时的下拉选择）
// 注意：这个路由返回带详细信息的客户列表，供前端自动填充使用
app.get('/api/tickets/customers', async (req, res) => {
  try {
    // 使用新的getOptions方法获取带详细信息的客户列表
    const customers = await Customer.getOptions();
    res.json(customers);
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 注册路由
app.use('/api/tickets', ticketRoutes);
app.use('/api/external', externalCaseRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/webhook', webhookRoutes);
app.use('/api/webhook', wechatRoutes);
app.use('/api/engineers', engineerRoutes);
app.use('/api/stats', statsRoutes);
app.use('/api/configs', configRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/upload', uploadRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.json({ 
    status: 'ok', 
    timestamp: new Date().toISOString(),
    customerCache: Customer.getCacheStatus()
  });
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
    
    // 初始化飞书客户数据
    console.log('[Startup] 正在初始化飞书客户数据...');
    try {
      await feishuDocService.syncCustomers();
      console.log('[Startup] 飞书客户数据初始化完成');
    } catch (error) {
      console.warn('[Startup] 飞书客户数据初始化失败（可能未配置）:', error.message);
      console.log('[Startup] 将继续使用空客户列表启动');
    }
    
    app.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`API Documentation: http://localhost:${PORT}/health`);
    });
  } catch (error) {
    console.error('Unable to start server:', error);
  }
}

// 设置定时同步任务（如果配置了）
function setupAutoSync() {
  const syncInterval = parseInt(process.env.CUSTOMER_SYNC_INTERVAL);
  if (syncInterval && syncInterval > 0) {
    console.log(`[AutoSync] 设置自动同步任务，间隔: ${syncInterval}ms`);
    setInterval(async () => {
      try {
        console.log('[AutoSync] 开始自动同步客户数据...');
        await feishuDocService.syncCustomers();
        console.log('[AutoSync] 自动同步完成');
      } catch (error) {
        console.error('[AutoSync] 自动同步失败:', error.message);
      }
    }, syncInterval);
  }
}

startServer().then(() => {
  setupAutoSync();
});
