/**
 * 客户管理路由
 * 支持飞书文档同步 + 数据库持久化
 */

const express = require('express');
const router = express.Router();
const { Customer, CustomerDAO } = require('../models');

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
    const customer = await Customer.update(req.params.id, req.body);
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

module.exports = router;
