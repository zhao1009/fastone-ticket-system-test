const express = require('express');
const router = express.Router();
const { Ticket, Message, Engineer } = require('../models');
const { Op } = require('sequelize');
const dayjs = require('dayjs');

// 获取统计数据
router.get('/summary', async (req, res) => {
  try {
    const now = new Date();
    const today = dayjs(now).startOf('day').toDate();
    const thisWeek = dayjs(now).startOf('week').toDate();
    
    // 工单统计
    const totalTickets = await Ticket.count();
    const pendingTickets = await Ticket.count({ where: { status: 'pending' } });
    const processingTickets = await Ticket.count({ where: { status: 'processing' } });
    const resolvedToday = await Ticket.count({
      where: {
        status: 'resolved',
        resolvedAt: { [Op.gte]: today }
      }
    });
    
    // 按优先级统计
    const byPriority = await Ticket.findAll({
      attributes: ['priority', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']],
      group: ['priority']
    });
    
    // 按状态统计
    const byStatus = await Ticket.findAll({
      attributes: ['status', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']],
      group: ['status']
    });
    
    // 工程师负载
    const engineers = await Engineer.findAll({
      attributes: ['id', 'name', 'status'],
      include: [{
        model: Ticket,
        as: 'assignee',
        where: { status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] } },
        required: false,
        attributes: ['id']
      }]
    });
    
    const engineerWorkload = engineers.map(e => ({
      id: e.id,
      name: e.name,
      status: e.status,
      tickets: e.assignees ? e.assignees.length : 0
    }));
    
    res.json({
      overview: {
        total: totalTickets,
        pending: pendingTickets,
        processing: processingTickets,
        resolvedToday
      },
      byPriority: byPriority.reduce((acc, item) => {
        acc[item.priority] = item.dataValues.count;
        return acc;
      }, {}),
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = item.dataValues.count;
        return acc;
      }, {}),
      engineerWorkload,
      timestamp: now.toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 获取趋势数据（最近 7 天）
router.get('/trend', async (req, res) => {
  try {
    const days = 7;
    const trend = [];
    
    for (let i = days - 1; i >= 0; i--) {
      const date = dayjs().subtract(i, 'day').startOf('day');
      const nextDate = date.add(1, 'day');
      
      const created = await Ticket.count({
        where: {
          createdAt: {
            [Op.gte]: date.toDate(),
            [Op.lt]: nextDate.toDate()
          }
        }
      });
      
      const resolved = await Ticket.count({
        where: {
          resolvedAt: {
            [Op.gte]: date.toDate(),
            [Op.lt]: nextDate.toDate()
          }
        }
      });
      
      trend.push({
        date: date.format('YYYY-MM-DD'),
        created,
        resolved
      });
    }
    
    res.json(trend);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
