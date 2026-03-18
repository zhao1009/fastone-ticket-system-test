const express = require('express');
const router = express.Router();
const { Config } = require('../models');

// 获取所有配置（按类型分组）
router.get('/', async (req, res) => {
  try {
    const { type } = req.query;
    const where = { enabled: true };
    if (type) where.type = type;
    
    const configs = await Config.findAll({
      where,
      order: [['type', 'ASC'], ['sortOrder', 'ASC'], ['createdAt', 'ASC']]
    });
    
    // 按类型分组
    const grouped = configs.reduce((acc, config) => {
      if (!acc[config.type]) acc[config.type] = [];
      acc[config.type].push({
        id: config.id,
        value: config.value,
        label: config.label,
        description: config.description
      });
      return acc;
    }, {});
    
    res.json(grouped);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 获取指定类型的配置列表
router.get('/:type', async (req, res) => {
  try {
    const configs = await Config.findAll({
      where: { 
        type: req.params.type,
        enabled: true 
      },
      order: [['sortOrder', 'ASC'], ['createdAt', 'ASC']]
    });
    
    res.json(configs.map(c => ({
      id: c.id,
      value: c.value,
      label: c.label,
      description: c.description
    })));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 创建配置项
router.post('/', async (req, res) => {
  try {
    const { type, value, label, sortOrder, description } = req.body;
    
    const config = await Config.create({
      id: `cfg_${type}_${Date.now()}`,
      type,
      value,
      label,
      sortOrder: sortOrder || 0,
      description,
      enabled: true
    });
    
    res.status(201).json(config);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 更新配置项
router.put('/:id', async (req, res) => {
  try {
    const config = await Config.findByPk(req.params.id);
    if (!config) {
      return res.status(404).json({ error: 'Config not found' });
    }
    
    await config.update(req.body);
    res.json(config);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 删除配置项（软删除 - 标记为禁用）
router.delete('/:id', async (req, res) => {
  try {
    const config = await Config.findByPk(req.params.id);
    if (!config) {
      return res.status(404).json({ error: 'Config not found' });
    }
    
    await config.update({ enabled: false });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
