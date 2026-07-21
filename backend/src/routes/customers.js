/**
 * 客户管理路由
 * 支持飞书文档同步 + 数据库持久化
 */

const express = require('express');
const { DataTypes } = require('sequelize');
const router = express.Router();
const { Customer, CustomerProfile, CustomerDAO } = require('../models');
const customerProfileSheetService = require('../services/customerProfileSheetService');

const PROFILE_FIELDS = [
  'summary',
  'businessBackground',
  'usageScenario',
  'keyContacts',
  'successCriteria',
  'risks',
  'nextSteps',
  'monitoringRetentionDays',
  'taskDataRetention',
  'alertConfigured',
  'backupConfigured',
  'clusterHaStatus',
  'ntpSyncCheck',
  'idleNodes',
  'fschedVersion',
  'authSystem',
  'accountInfo',
  'customConfig',
  'notes'
];

function emptyProfile(customerId) {
  return PROFILE_FIELDS.reduce((profile, field) => {
    profile[field] = '';
    return profile;
  }, { customerId });
}

function mergeProfiles(...profiles) {
  return profiles.reduce((merged, profile) => {
    if (!profile) return merged;

    for (const [key, value] of Object.entries(profile)) {
      if (value !== null && value !== undefined && String(value) !== '') {
        merged[key] = value;
      }
    }

    return merged;
  }, {});
}

const PROFILE_COLUMN_DEFINITIONS = {
  monitoring_retention_days: { type: DataTypes.STRING(64) },
  task_data_retention: { type: DataTypes.STRING(64) },
  alert_configured: { type: DataTypes.STRING(64) },
  backup_configured: { type: DataTypes.STRING(64) },
  cluster_ha_status: { type: DataTypes.STRING(128) },
  ntp_sync_check: { type: DataTypes.STRING(128) },
  idle_nodes: { type: DataTypes.STRING(128) },
  fsched_version: { type: DataTypes.STRING(128) },
  auth_system: { type: DataTypes.STRING(255) },
  account_info: { type: DataTypes.TEXT },
  custom_config: { type: DataTypes.TEXT }
};

function pickProfilePayload(body = {}) {
  return PROFILE_FIELDS.reduce((payload, field) => {
    if (Object.prototype.hasOwnProperty.call(body, field)) {
      payload[field] = body[field] == null ? '' : String(body[field]);
    }
    return payload;
  }, {});
}

async function ensureCustomerProfileTable() {
  await CustomerProfile.sync();

  const queryInterface = CustomerProfile.sequelize.getQueryInterface();
  const table = await queryInterface.describeTable('customer_profiles');

  for (const [columnName, definition] of Object.entries(PROFILE_COLUMN_DEFINITIONS)) {
    if (!table[columnName]) {
      await queryInterface.addColumn('customer_profiles', columnName, definition);
    }
  }
}

// 获取客户列表（用于下拉选择）
router.get('/options', async (req, res) => {
  try {
    const options = await Customer.getOptions();
    res.json(options);
  } catch (error) {
    console.error('Get customer options error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取所有客户列表
router.get('/', async (req, res) => {
  try {
    const { search, source, status } = req.query;
    let customers;

    if (search) {
      customers = await Customer.search(search);
    } else {
      const where = {};
      if (source) where.source = source;
      if (status) where.status = status;
      customers = await Customer.findAll({ where });
    }

    res.json(customers);
  } catch (error) {
    console.error('Get customers error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 根据名称搜索客户
router.get('/search/:name', async (req, res) => {
  try {
    const customers = await Customer.search(req.params.name);
    res.json(customers);
  } catch (error) {
    console.error('Search customers error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 手动触发客户数据同步（从飞书）
router.post('/sync', async (req, res) => {
  try {
    const customers = await Customer.syncFromFeishu();
    res.json({
      success: true,
      message: `成功同步 ${customers.length} 个客户`,
      count: customers.length
    });
  } catch (error) {
    console.error('Sync customers error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取缓存状态
router.get('/status/cache', async (req, res) => {
  try {
    const status = Customer.getCacheStatus();
    res.json(status);
  } catch (error) {
    console.error('Get cache status error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取客户统计
router.get('/stats/summary', async (req, res) => {
  try {
    const stats = await CustomerDAO.getStats();
    res.json(stats);
  } catch (error) {
    console.error('Get customer stats error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取客户编辑表单字段选项（来自数据库已有值）
router.get('/field-options', async (req, res) => {
  try {
    const options = await CustomerDAO.getFieldOptions();
    res.json(options);
  } catch (error) {
    console.error('Get customer field options error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取客户 Profile
router.get('/:id/profile', async (req, res) => {
  try {
    await ensureCustomerProfileTable();

    const customer = await Customer.findByPk(req.params.id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const localProfile = await CustomerProfile.findByPk(req.params.id);
    let feishuProfile = null;
    let feishuSync = { success: false, skipped: true };

    try {
      const result = await customerProfileSheetService.getProfile(
        customer.toJSON ? customer.toJSON() : customer
      );
      if (result) {
        feishuProfile = result.profile;
        feishuSync = { success: true, rowNumber: result.rowNumber, matchedColumns: result.matchedColumns };
      } else {
        feishuSync = { success: false, skipped: true, error: '飞书表格中未找到该客户 Profile 行' };
      }
    } catch (syncError) {
      console.error('Load customer profile from Feishu sheet error:', syncError.message);
      feishuSync = { success: false, error: syncError.message };
    }

    const profile = mergeProfiles(
      emptyProfile(req.params.id),
      localProfile?.toJSON ? localProfile.toJSON() : localProfile,
      feishuProfile
    );

    res.json({
      customer,
      profile,
      feishuSync
    });
  } catch (error) {
    console.error('Get customer profile error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 更新客户 Profile
router.put('/:id/profile', async (req, res) => {
  try {
    await ensureCustomerProfileTable();

    const customer = await Customer.findByPk(req.params.id);
    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    const payload = pickProfilePayload(req.body);
    await CustomerProfile.upsert({
      customerId: req.params.id,
      ...payload
    });

    const savedProfile = await CustomerProfile.findByPk(req.params.id);
    let feishuSync = { success: false, skipped: true };

    try {
      const result = await customerProfileSheetService.upsertProfile(
        customer.toJSON ? customer.toJSON() : customer,
        savedProfile.toJSON ? savedProfile.toJSON() : savedProfile
      );
      feishuSync = { success: true, ...result };
    } catch (syncError) {
      console.error('Sync customer profile to Feishu sheet error:', syncError.message);
      feishuSync = { success: false, error: syncError.message };
    }

    res.json({
      success: true,
      customer,
      profile: savedProfile,
      feishuSync
    });
  } catch (error) {
    console.error('Update customer profile error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取客户详情
router.get('/:id', async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);

    if (!customer) {
      return res.status(404).json({ error: 'Customer not found' });
    }

    res.json(customer);
  } catch (error) {
    console.error('Get customer detail error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 创建客户
router.post('/', async (req, res) => {
  try {
    const customer = await Customer.create(req.body);
    res.status(201).json(customer);
  } catch (error) {
    console.error('Create customer error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 更新客户
router.put('/:id', async (req, res) => {
  try {
    const customer = await Customer.updateById(req.params.id, req.body);
    res.json(customer);
  } catch (error) {
    console.error('Update customer error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 删除客户
router.delete('/:id', async (req, res) => {
  try {
    await Customer.delete(req.params.id);
    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('Delete customer error:', error);
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
