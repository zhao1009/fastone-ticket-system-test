const express = require('express');
const router = express.Router();
const { Engineer, Ticket } = require('../models');
const { Op } = require('sequelize');

// 获取工程师列表 - 优化版本
router.get('/', async (req, res) => {
  try {
    const engineers = await Engineer.findAll({
      attributes: ['id', 'name', 'email', 'role', 'status', 'expertise', 'regions'],
      order: [['createdAt', 'ASC']],
      raw: true
    });

    // 优化：使用聚合查询获取所有工程师的工单数
    const ticketCounts = await Ticket.findAll({
      attributes: [
        'assigneeId',
        [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
      ],
      where: {
        status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] }
      },
      group: ['assigneeId'],
      raw: true
    });

    // 构建工单数映射
    const countMap = ticketCounts.reduce((acc, item) => {
      acc[item.assigneeId] = parseInt(item.count);
      return acc;
    }, {});

    // 合并数据
    const result = engineers.map(e => ({
      ...e,
      currentTickets: countMap[e.id] || 0
    }));

    res.json(result);
  } catch (error) {
    console.error('Get engineers error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取工程师详情
router.get('/:id', async (req, res) => {
  try {
    const engineer = await Engineer.findByPk(req.params.id);

    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    // 获取该工程师的工单
    const tickets = await Ticket.findAll({
      where: {
        assigneeId: req.params.id,
        status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] }
      }
    });

    const result = engineer.toJSON();
    result.tickets = tickets;

    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 创建工程师
router.post('/', async (req, res) => {
  try {
    const { id, name, email, password, role, expertise, regions, status } = req.body;

    const engineer = await Engineer.create({
      id: id || `eng_${Date.now()}`,
      name,
      email,
      password: password || '123456',
      role: role || 'engineer',
      expertise: expertise || [],
      regions: regions || [],
      status: status || 'active'
    });

    res.status(201).json(engineer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 更新工程师
router.put('/:id', async (req, res) => {
  try {
    const { name, role, expertise, regions, status } = req.body;

    const engineer = await Engineer.findByPk(req.params.id);
    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    await engineer.update({
      name,
      role,
      expertise: expertise || [],
      regions: regions || [],
      status
    });

    res.json(engineer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 删除工程师
router.delete('/:id', async (req, res) => {
  try {
    const { sequelize } = require('../models');

    const engineer = await Engineer.findByPk(req.params.id);
    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    // 使用原生 SQL 更新工单，绕过 Sequelize 的外键检查
    await sequelize.query(
      'UPDATE tickets SET assignee_id = NULL, assignee_name = NULL WHERE assignee_id = ?',
      { replacements: [req.params.id] }
    );

    // 使用原生 SQL 删除工程师，绕过外键约束
    await sequelize.query(
      'DELETE FROM engineers WHERE id = ?',
      { replacements: [req.params.id] }
    );

    res.json({ success: true, message: '删除成功' });
  } catch (error) {
    console.error('Delete engineer error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 修改密码
router.put('/:id/password', async (req, res) => {
  try {
    const { password } = req.body;

    const engineer = await Engineer.findByPk(req.params.id);
    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    await engineer.update({ password });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 更新工程师状态
router.put('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const engineer = await Engineer.findByPk(req.params.id);

    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }

    await engineer.update({ status });
    res.json(engineer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
