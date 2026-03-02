const express = require('express');
const router = express.Router();
const { Ticket, Message, Engineer, Customer } = require('../models');
const { Op } = require('sequelize');

// 获取工单列表
router.get('/', async (req, res) => {
  try {
    const { status, assigneeId, priority, page = 1, limit = 20 } = req.query;
    const where = {};
    
    if (status) where.status = status;
    if (assigneeId) where.assigneeId = assigneeId;
    if (priority) where.priority = priority;
    
    const tickets = await Ticket.findAndCountAll({
      where,
      include: [{ model: Engineer, as: 'assignee', attributes: ['id', 'name'] }],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: (parseInt(page) - 1) * parseInt(limit)
    });
    
    res.json({
      total: tickets.count,
      page: parseInt(page),
      data: tickets.rows
    });
  } catch (error) {
    console.error('Get tickets error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取工单详情
router.get('/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findByPk(req.params.id, {
      include: [
        { model: Message, as: 'messages', order: [['createdAt', 'ASC']] },
        { model: Engineer, as: 'assignee', attributes: ['id', 'name', 'email'] }
      ]
    });
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 创建工单
router.post('/', async (req, res) => {
  try {
    const ticket = await Ticket.create(req.body);
    res.status(201).json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 分配工单
router.put('/:id/assign', async (req, res) => {
  try {
    const { assigneeId, assigneeName } = req.body;
    const ticket = await Ticket.findByPk(req.params.id);
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    await ticket.update({
      assigneeId,
      assigneeName,
      status: 'assigned',
      assignedAt: new Date()
    });
    
    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 回复工单
router.post('/:id/reply', async (req, res) => {
  try {
    const { content, senderId, senderName, senderType = 'engineer', visibility = 'public' } = req.body;
    
    const message = await Message.create({
      ticketId: req.params.id,
      senderType,
      senderId,
      senderName,
      content,
      visibility,
      sourceChannel: 'system'
    });
    
    // 如果工单是 pending 状态，改为 processing
    const ticket = await Ticket.findByPk(req.params.id);
    if (ticket && ticket.status === 'pending') {
      await ticket.update({ status: 'processing' });
    }
    
    res.json(message);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 更新工单状态
router.put('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const ticket = await Ticket.findByPk(req.params.id);
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    const updateData = { status };
    if (status === 'resolved') {
      updateData.resolvedAt = new Date();
    }
    
    await ticket.update(updateData);
    res.json(ticket);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 删除工单
router.delete('/:id', async (req, res) => {
  try {
    const ticket = await Ticket.findByPk(req.params.id);
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    await ticket.destroy();
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
