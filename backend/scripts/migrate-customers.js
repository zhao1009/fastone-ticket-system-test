#!/usr/bin/env node
/**
 * 数据库迁移脚本 - 客户表结构更新
 * 根据飞书文档实际字段结构调整
 *
 * 用法:
 *   node scripts/migrate-customers.js
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const { sequelize } = require('../src/models');

async function migrate() {
  console.log('========================================');
  console.log('客户表数据库迁移工具');
  console.log('========================================\n');

  try {
    // 检查 customers 表是否存在
    const tableExists = await sequelize.query(
      `SELECT name FROM sqlite_master WHERE type='table' AND name='customers'`,
      { type: sequelize.QueryTypes.SELECT }
    );

    if (tableExists.length === 0) {
      console.log('customers 表不存在，创建新表...');

      // 创建完整的 customers 表（根据飞书文档字段）
      await sequelize.query(`
        CREATE TABLE customers (
          id VARCHAR(64) PRIMARY KEY,
          name VARCHAR(255) NOT NULL COMMENT '客户名称',
          deploy_id VARCHAR(128) COMMENT '部署 ID',
          product_lines VARCHAR(255) COMMENT '产品线',
          cloud_vendor VARCHAR(128) COMMENT '云厂商',
          deploy_region VARCHAR(128) COMMENT '部署区域',
          current_version VARCHAR(64) COMMENT '当前部署版本',
          price_version VARCHAR(64) COMMENT '价格版本',
          tech_support VARCHAR(64) COMMENT '技术支持',
          site_description TEXT COMMENT '站点描述',
          sales VARCHAR(128) COMMENT '销售',
          sc VARCHAR(128) COMMENT 'SC',
          support VARCHAR(128) COMMENT 'Support',
          env_status VARCHAR(64) COMMENT '环境状态',
          env_type VARCHAR(64) COMMENT '环境类型',
          env_create_time DATETIME COMMENT '环境创建时间',
          license_status VARCHAR(64) COMMENT 'License 状态',
          license_expire_date DATE COMMENT 'License 到期时间',
          license_remaining_days INTEGER COMMENT 'License 剩余天数',
          stage VARCHAR(32) DEFAULT 'POC' COMMENT '客户阶段',
          sla_level VARCHAR(32) DEFAULT 'standard' COMMENT 'SLA 等级',
          status VARCHAR(32) DEFAULT 'active' COMMENT '状态',
          remark TEXT COMMENT '备注',
          source VARCHAR(32) DEFAULT 'feishu' COMMENT '数据来源',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
      `);

      console.log('✅ customers 表创建成功');
    } else {
      console.log('customers 表已存在，检查字段...\n');

      // 获取现有列
      const columns = await sequelize.query(
        `PRAGMA table_info(customers)`,
        { type: sequelize.QueryTypes.SELECT }
      );

      const columnNames = columns.map(c => c.name);

      // 需要添加的列（飞书文档字段）
      const newColumns = [
        { name: 'deploy_id', sql: 'deploy_id VARCHAR(128)' },
        { name: 'product_lines', sql: 'product_lines VARCHAR(255)' },
        { name: 'cloud_vendor', sql: 'cloud_vendor VARCHAR(128)' },
        { name: 'current_version', sql: 'current_version VARCHAR(64)' },
        { name: 'price_version', sql: 'price_version VARCHAR(64)' },
        { name: 'tech_support', sql: 'tech_support VARCHAR(64)' },
        { name: 'site_description', sql: 'site_description TEXT' },
        { name: 'sales', sql: 'sales VARCHAR(128)' },
        { name: 'sc', sql: 'sc VARCHAR(128)' },
        { name: 'support', sql: 'support VARCHAR(128)' },
        { name: 'env_status', sql: 'env_status VARCHAR(64)' },
        { name: 'env_type', sql: 'env_type VARCHAR(64)' },
        { name: 'env_create_time', sql: 'env_create_time DATETIME' },
        { name: 'license_status', sql: 'license_status VARCHAR(64)' },
        { name: 'license_expire_date', sql: 'license_expire_date DATE' },
        { name: 'license_remaining_days', sql: 'license_remaining_days INTEGER' }
      ];

      let altered = false;
      for (const col of newColumns) {
        if (!columnNames.includes(col.name)) {
          console.log(`  添加列：${col.name}`);
          await sequelize.query(`ALTER TABLE customers ADD COLUMN ${col.sql}`);
          altered = true;
        } else {
          console.log(`  列已存在：${col.name}`);
        }
      }

      if (altered) {
        console.log('\n✅ 表结构更新成功');
      } else {
        console.log('\n✓ 表结构已是最新');
      }
    }

    // 创建索引
    console.log('\n创建索引...');

    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_customers_stage ON customers(stage)',
      'CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status)',
      'CREATE INDEX IF NOT EXISTS idx_customers_source ON customers(source)',
      'CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name)',
      'CREATE INDEX IF NOT EXISTS idx_customers_deploy_id ON customers(deploy_id)',
      'CREATE INDEX IF NOT EXISTS idx_customers_license_status ON customers(license_status)',
      'CREATE INDEX IF NOT EXISTS idx_customers_license_expire ON customers(license_expire_date)'
    ];

    for (const sql of indexes) {
      await sequelize.query(sql);
    }
    console.log('✅ 索引创建成功');

    // 显示表信息
    const tableInfo = await sequelize.query(
      `PRAGMA table_info(customers)`,
      { type: sequelize.QueryTypes.SELECT }
    );

    console.log('\n表结构:');
    console.log('┌────────────────────────────┬─────────────────────────────────────────┐');
    console.log('│ 字段名                     │ 类型                                    │');
    console.log('├────────────────────────────┼─────────────────────────────────────────┤');
    for (const col of tableInfo) {
      const fieldName = col.name.padEnd(26);
      const fieldType = (col.type + (col.dflt_value ? ` DEFAULT ${col.dflt_value}` : '')).padEnd(39);
      console.log(`│ ${fieldName} │ ${fieldType} │`);
    }
    console.log('└────────────────────────────┴─────────────────────────────────────────┘');

    console.log('\n========================================');
    console.log('迁移完成!');
    console.log('========================================');

  } catch (error) {
    console.error('\n迁移失败!');
    console.error('错误:', error.message);
    console.error(error);
    process.exit(1);
  }
}

migrate().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('未处理的错误:', err);
  process.exit(1);
});
