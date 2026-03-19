const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');
const Config = require('./config');

// Ticket 模型
const Ticket = sequelize.define('Ticket', {
  id: {
    type: DataTypes.STRING(32),
    primaryKey: true,
    defaultValue: () => {
      // 生成格式化时间戳: YYYYMMDDHHmmss
      const now = new Date()
      const timestamp = now.getFullYear().toString() +
                       String(now.getMonth() + 1).padStart(2, '0') +
                       String(now.getDate()).padStart(2, '0') +
                       String(now.getHours()).padStart(2, '0') +
                       String(now.getMinutes()).padStart(2, '0') +
                       String(now.getSeconds()).padStart(2, '0')
      const randomCode = Math.random().toString(36).substr(2, 4).toUpperCase()
      return `TK-${timestamp}-${randomCode}`
    }
  },
  title: { type: DataTypes.STRING(255), allowNull: false },
  description: { type: DataTypes.TEXT },
  
  // 客户信息
  customerId: { type: DataTypes.STRING(64), field: 'customer_id' },
  customerName: { type: DataTypes.STRING(128), field: 'customer_name' },
  channel: { type: DataTypes.ENUM('feishu', 'wechat', 'dingtalk', 'email', 'web'), allowNull: false },
  channelUserId: { type: DataTypes.STRING(128), field: 'channel_user_id' },
  sessionId: { type: DataTypes.STRING(128), field: 'session_id' },
  
  // 分类
  priority: { type: DataTypes.ENUM('P0', 'P1', 'P2', 'P3'), defaultValue: 'P2' },
  stage: { type: DataTypes.ENUM('POC', 'pilot', 'promotion', 'mature', 'renewal') },
  productLine: { type: DataTypes.STRING(64), field: 'product_line' },
  platformVersion: { type: DataTypes.STRING(32), field: 'platform_version' },
  deployRegion: { type: DataTypes.STRING(32), field: 'deploy_region' },
  category: { type: DataTypes.STRING(64) },
  
  // 状态
  status: { 
    type: DataTypes.ENUM('pending', 'assigned', 'processing', 'waiting_customer', 'resolved', 'closed'),
    defaultValue: 'pending'
  },
  assigneeId: { type: DataTypes.STRING(64), field: 'assignee_id' },
  assigneeName: { type: DataTypes.STRING(128), field: 'assignee_name' },
  
  // 时间戳
  assignedAt: { type: DataTypes.DATE, field: 'assigned_at' },
  resolvedAt: { type: DataTypes.DATE, field: 'resolved_at' },
  slaDeadline: { type: DataTypes.DATE, field: 'sla_deadline' }
}, {
  tableName: 'tickets',
  timestamps: true,
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
});

// Message 模型
const Message = sequelize.define('Message', {
  ticketId: { type: DataTypes.STRING(32), field: 'ticket_id', allowNull: false },
  senderType: { 
    type: DataTypes.ENUM('customer', 'engineer', 'system', 'bot'),
    field: 'sender_type',
    allowNull: false
  },
  senderId: { type: DataTypes.STRING(64), field: 'sender_id', allowNull: false },
  senderName: { type: DataTypes.STRING(128), field: 'sender_name' },
  content: { type: DataTypes.TEXT, allowNull: false },
  contentType: { 
    type: DataTypes.ENUM('text', 'image', 'file', 'rich_text'),
    field: 'content_type',
    defaultValue: 'text'
  },
  attachments: { type: DataTypes.JSON },
  sourceChannel: { type: DataTypes.STRING(32), field: 'source_channel' },
  visibility: { 
    type: DataTypes.ENUM('public', 'internal'),
    defaultValue: 'public'
  }
}, {
  tableName: 'messages',
  timestamps: true,
  createdAt: 'createdAt',
  updatedAt: false
});

// Engineer 模型
const Engineer = sequelize.define('Engineer', {
  id: { type: DataTypes.STRING(64), primaryKey: true },
  name: { type: DataTypes.STRING(128), allowNull: false },
  email: { type: DataTypes.STRING(128), unique: true },
  password: { type: DataTypes.STRING(255), allowNull: false },
  role: { 
    type: DataTypes.ENUM('engineer', 'senior', 'admin', 'super_admin'),
    defaultValue: 'engineer'
  },
  status: {
    type: DataTypes.ENUM('active', 'busy', 'offline', 'vacation'),
    defaultValue: 'active'
  },
  expertise: { type: DataTypes.JSON },
  regions: { type: DataTypes.JSON },
  maxTickets: { type: DataTypes.INTEGER, field: 'max_tickets', defaultValue: 10 }
}, {
  tableName: 'engineers',
  timestamps: true
});

// Customer 模型
const Customer = sequelize.define('Customer', {
  id: { type: DataTypes.STRING(64), primaryKey: true },
  name: { type: DataTypes.STRING(128), allowNull: false },
  stage: {
    type: DataTypes.ENUM('POC', 'pilot', 'promotion', 'mature', 'renewal'),
    defaultValue: 'POC'
  },
  contactName: { type: DataTypes.STRING(128), field: 'contact_name' },
  contactPhone: { type: DataTypes.STRING(32), field: 'contact_phone' },
  contactEmail: { type: DataTypes.STRING(128), field: 'contact_email' },
  deployRegion: { type: DataTypes.STRING(32), field: 'deploy_region' },
  feishuUserId: { type: DataTypes.STRING(128), field: 'feishu_user_id' },
  wechatUserId: { type: DataTypes.STRING(128), field: 'wechat_user_id' }
}, {
  tableName: 'customers',
  timestamps: true
});

// 关联关系
Ticket.hasMany(Message, { foreignKey: 'ticketId', as: 'messages' });
Message.belongsTo(Ticket, { foreignKey: 'ticketId' });

Ticket.belongsTo(Engineer, { foreignKey: 'assigneeId', as: 'assignee' });
Ticket.belongsTo(Customer, { foreignKey: 'customerId' });

module.exports = { sequelize, Ticket, Message, Engineer, Customer, Config };
