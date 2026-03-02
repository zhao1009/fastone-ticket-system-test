const express = require('express');
const router = express.Router();
const { Engineer, Ticket } = require('../models');
const { Op } = require('sequelize');

// 获取工程师列表
router.get('/', async (req, res) => {
  try {
    const engineers = await Engineer.findAll({
      attributes: ['id', 'name', 'email', 'role', 'status', 'expertise', 'maxTickets'],
      include: [{
        model: Ticket,
        as: 'assignee',
        where: { status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] } },
        required: false,
        attributes: ['id']
      }],
      order: [['createdAt', 'ASC']]
    });
    
    // 计算每个工程师的当前工单数
    const result = engineers.map(e => {
      const data = e.toJSON();
      data.currentTickets = data.assignees ? data.assignees.length : 0;
      delete data.assignees;
      return data;
    });
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 获取工程师详情
router.get('/:id', async (req, res) => {
  try {
    const engineer = await Engineer.findByPk(req.params.id, {
      include: [{
        model: Ticket,
        as: 'assignee',
        where: { status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] } },
        required: false
      }]
    });
    
    if (!engineer) {
      return res.status(404).json({ error: 'Engineer not found' });
    }
    
    res.json(engineer);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 创建/更新工程师
router.post('/', async (req, res) => {
  try {
    const { id, name, email, role, expertise, regions, maxTickets, status } = req.body;
    
    const [engineer, created] = await Engineer.upsert({
      id: id || `eng_${Date.now()}`,
      name,
      email,
      role: role || 'engineer',
      expertise: expertise || [],
      regions: regions || [],
      maxTickets: maxTickets || 10,
      status: status || 'active'
    });
    
    res.status(created ? 201 : 200).json(engineer);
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
