const { Sequelize } = require('sequelize');
require('dotenv').config();

// 使用 SQLite 方便演示，无需安装 MySQL
const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: process.env.DB_STORAGE || './database.sqlite',
  logging: false
});

module.exports = sequelize;
