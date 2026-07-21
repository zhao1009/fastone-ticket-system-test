const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');
const Config = require('./config');
const CustomerDAO = require('./customerDAO');

// Ticket 模型
const Ticket = sequelize.define('Ticket', {
  id: {
    type: DataTypes.STRING(32),
    primaryKey: true,
    defaultValue: () => {
      // 生成格式化时间戳：YYYYMMDDHHmmss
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
  stage: { type: DataTypes.ENUM('临时', 'POC', '生产', 'pilot', 'promotion', 'mature', 'renewal') },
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

// TicketAttachment 模型：索引工单描述和回复正文中的 /uploads 图片
const TicketAttachment = sequelize.define('TicketAttachment', {
  id: {
    type: DataTypes.UUID,
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4
  },
  ticketId: {
    type: DataTypes.STRING(32),
    field: 'ticket_id',
    allowNull: false
  },
  messageId: {
    type: DataTypes.INTEGER,
    field: 'message_id',
    allowNull: true
  },
  sourceType: {
    type: DataTypes.ENUM('ticket_description', 'message_content', 'attachment'),
    field: 'source_type',
    allowNull: false
  },
  fileUrl: {
    type: DataTypes.STRING(512),
    field: 'file_url',
    allowNull: false
  },
  fileName: {
    type: DataTypes.STRING(255),
    field: 'file_name'
  },
  filePath: {
    type: DataTypes.STRING(512),
    field: 'file_path'
  },
  mimeType: {
    type: DataTypes.STRING(128),
    field: 'mime_type'
  },
  fileSize: {
    type: DataTypes.INTEGER,
    field: 'file_size'
  },
  fileHash: {
    type: DataTypes.STRING(128),
    field: 'file_hash'
  }
}, {
  tableName: 'ticket_attachments',
  timestamps: true,
  createdAt: 'createdAt',
  updatedAt: 'updatedAt',
  indexes: [
    { fields: ['ticket_id'] },
    { fields: ['message_id'] },
    { fields: ['file_url'] }
  ]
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
  regions: { type: DataTypes.JSON }
}, {
  tableName: 'engineers',
  timestamps: true
});

// Customer 模型 - 支持飞书文档数据源 + 数据库持久化
const Customer = sequelize.define('Customer', {
  id: { type: DataTypes.STRING(64), primaryKey: true },
  name: { type: DataTypes.STRING(255), allowNull: false },
  // 飞书文档特有字段
  deployId: { type: DataTypes.STRING(128), field: 'deploy_id' },
  productLines: { type: DataTypes.STRING(255), field: 'product_lines' },
  cloudVendor: { type: DataTypes.STRING(128), field: 'cloud_vendor' },
  deployRegion: { type: DataTypes.STRING(128), field: 'deploy_region' },
  currentVersion: { type: DataTypes.STRING(64), field: 'current_version' },
  priceVersion: { type: DataTypes.STRING(64), field: 'price_version' },
  techSupport: { type: DataTypes.STRING(64), field: 'tech_support' },
  siteDescription: { type: DataTypes.TEXT, field: 'site_description' },
  sales: { type: DataTypes.STRING(128), field: 'sales' },
  sc: { type: DataTypes.STRING(128), field: 'sc' },
  support: { type: DataTypes.STRING(128), field: 'support' },
  envStatus: { type: DataTypes.STRING(64), field: 'env_status' },
  envType: { type: DataTypes.STRING(64), field: 'env_type' },
  envCreateTime: { type: DataTypes.DATE, field: 'env_create_time' },
  licenseStatus: { type: DataTypes.STRING(64), field: 'license_status' },
  licenseExpireDate: { type: DataTypes.DATE, field: 'license_expire_date' },
  licenseRemainingDays: { type: DataTypes.INTEGER, field: 'license_remaining_days' },
  serviceLevel: {
    type: DataTypes.ENUM('标准服务', '高级服务', '定制服务'),
    defaultValue: '标准服务',
    field: 'service_level'
  },
  serviceExpireDate: { type: DataTypes.DATE, field: 'service_expire_date' },
  // 通用字段
  industry: { type: DataTypes.STRING(64), field: 'industry' },
  stage: {
    type: DataTypes.ENUM('临时', 'POC', '生产', 'pilot', 'promotion', 'mature', 'renewal'),
    defaultValue: '临时'
  },
  slaLevel: {
    type: DataTypes.ENUM('standard', 'premium', 'enterprise'),
    defaultValue: 'standard',
    field: 'sla_level'
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active'
  },
  remark: { type: DataTypes.TEXT, field: 'remark' },
  source: {
    type: DataTypes.ENUM('feishu', 'manual', 'api'),
    defaultValue: 'feishu',
    field: 'source'
  }
}, {
  tableName: 'customers',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

// CustomerProfile 模型：客户 Profile 独立持久化，避免被飞书客户同步覆盖
const CustomerProfile = sequelize.define('CustomerProfile', {
  customerId: {
    type: DataTypes.STRING(64),
    primaryKey: true,
    field: 'customer_id',
    allowNull: false
  },
  summary: { type: DataTypes.TEXT },
  businessBackground: { type: DataTypes.TEXT, field: 'business_background' },
  usageScenario: { type: DataTypes.TEXT, field: 'usage_scenario' },
  keyContacts: { type: DataTypes.TEXT, field: 'key_contacts' },
  successCriteria: { type: DataTypes.TEXT, field: 'success_criteria' },
  risks: { type: DataTypes.TEXT },
  nextSteps: { type: DataTypes.TEXT, field: 'next_steps' },
  monitoringRetentionDays: { type: DataTypes.STRING(64), field: 'monitoring_retention_days' },
  taskDataRetention: { type: DataTypes.STRING(64), field: 'task_data_retention' },
  alertConfigured: { type: DataTypes.STRING(64), field: 'alert_configured' },
  backupConfigured: { type: DataTypes.STRING(64), field: 'backup_configured' },
  clusterHaStatus: { type: DataTypes.STRING(128), field: 'cluster_ha_status' },
  ntpSyncCheck: { type: DataTypes.STRING(128), field: 'ntp_sync_check' },
  idleNodes: { type: DataTypes.STRING(128), field: 'idle_nodes' },
  fschedVersion: { type: DataTypes.STRING(128), field: 'fsched_version' },
  authSystem: { type: DataTypes.STRING(255), field: 'auth_system' },
  accountInfo: { type: DataTypes.TEXT, field: 'account_info' },
  customConfig: { type: DataTypes.TEXT, field: 'custom_config' },
  notes: { type: DataTypes.TEXT }
}, {
  tableName: 'customer_profiles',
  timestamps: true,
  createdAt: 'created_at',
  updatedAt: 'updated_at'
});

// 覆盖 Customer 模型的方法，使用飞书文档数据源 + 数据库持久化
Customer.findAll = async function(options = {}) {
  return await CustomerDAO.findAll(options);
};

Customer.findByPk = async function(id) {
  return await CustomerDAO.findByPk(id);
};

Customer.findOne = async function(options = {}) {
  return await CustomerDAO.findOne(options);
};

Customer.create = async function(data) {
  return await CustomerDAO.create(data);
};

Customer.upsert = async function(data) {
  return await CustomerDAO.upsert(data);
};

Customer.bulkCreate = async function(dataList) {
  return await CustomerDAO.bulkCreate(dataList);
};

Customer.destroy = async function(options) {
  return await CustomerDAO.delete(options.where.id);
};

// 添加 DAO 特有的方法
Customer.search = async function(keyword) {
  return await CustomerDAO.search(keyword);
};

Customer.findByName = async function(name) {
  return await CustomerDAO.findByName(name);
};

Customer.updateById = async function(id, data) {
  return await CustomerDAO.update(id, data);
};

Customer.delete = async function(id) {
  return await CustomerDAO.delete(id);
};

Customer.getOptions = async function() {
  return await CustomerDAO.getOptions();
};

Customer.forceSync = async function() {
  return await CustomerDAO.forceSync();
};

Customer.getCacheStatus = function() {
  return CustomerDAO.getCacheStatus();
};

Customer.syncFromFeishu = async function() {
  return await CustomerDAO.syncFromFeishu();
};

// 关联关系
Ticket.hasMany(Message, { foreignKey: 'ticketId', as: 'messages' });
Message.belongsTo(Ticket, { foreignKey: 'ticketId' });

Ticket.hasMany(TicketAttachment, { foreignKey: 'ticketId', as: 'attachments' });
TicketAttachment.belongsTo(Ticket, { foreignKey: 'ticketId' });
Message.hasMany(TicketAttachment, { foreignKey: 'messageId', as: 'fileAttachments' });
TicketAttachment.belongsTo(Message, { foreignKey: 'messageId' });

Ticket.belongsTo(Engineer, { foreignKey: 'assigneeId', as: 'assignee' });
// Customer 关联不再使用外键约束，因为数据来自飞书文档
Ticket.belongsTo(Customer, { foreignKey: 'customerId', constraints: false });
Customer.hasOne(CustomerProfile, { foreignKey: 'customerId', as: 'profile', constraints: false });
CustomerProfile.belongsTo(Customer, { foreignKey: 'customerId', as: 'customer', constraints: false });

module.exports = { sequelize, Ticket, Message, TicketAttachment, Engineer, Customer, CustomerProfile, Config, CustomerDAO };
