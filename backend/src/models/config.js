const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');

// 系统配置表 - 存储下拉选项等配置
const Config = sequelize.define('Config', {
  id: {
    type: DataTypes.STRING(64),
    primaryKey: true
  },
  // 配置类型: stage-客户阶段, productLine-产品线, platformVersion-平台版本, 
  // deployRegion-部署区域, eventType-事件类型
  type: {
    type: DataTypes.STRING(32),
    allowNull: false,
    field: 'type'
  },
  // 配置值
  value: {
    type: DataTypes.STRING(128),
    allowNull: false,
    field: 'value'
  },
  // 显示名称
  label: {
    type: DataTypes.STRING(128),
    allowNull: false,
    field: 'label'
  },
  // 排序
  sortOrder: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    field: 'sort_order'
  },
  // 是否启用
  enabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  // 描述
  description: {
    type: DataTypes.TEXT
  }
}, {
  tableName: 'configs',
  timestamps: true
});

module.exports = Config;
