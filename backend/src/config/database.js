const { Sequelize } = require('sequelize');
require('dotenv').config();

// 使用 SQLite 方便演示，无需安装 MySQL
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: process.env.DB_STORAGE || './database.sqlite',
  logging: false,
  // 连接池配置
  pool: {
    max: 10,        // 最大连接数
    min: 2,         // 最小连接数
    acquire: 30000, // 获取连接超时时间 (ms)
    idle: 10000     // 连接空闲时间 (ms)
  },
  // 查询超时配置
  dialectOptions: {
    timeout: 30000  // SQLite 查询超时
  },
  // 重试配置
  retry: {
    max: 3,         // 最大重试次数
    timeout: 30000  // 重试超时时间
  }
});

module.exports = sequelize;
