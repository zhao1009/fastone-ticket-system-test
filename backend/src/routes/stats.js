const express = require('express');
const router = express.Router();
const { Ticket, Message, Engineer, sequelize } = require('../models');
const { Op, Sequelize } = require('sequelize');
const dayjs = require('dayjs');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// 获取统计数据 - 优化版本
router.get('/summary', async (req, res) => {
  try {
    const { userId, userRole } = req.query;
    const now = new Date();
    const today = dayjs(now).startOf('day').toDate();

    // 构建查询条件
    const where = {};

    // 如果是工程师（非管理员），只能看到自己的工单统计
    if (userId && userRole !== 'admin' && userRole !== 'super_admin') {
      where.assigneeId = userId;
    }

    // 优化：使用单次查询获取所有统计数据
    // 注意：使用下划线字段名（数据库实际字段名）
    const [statsResult] = await sequelize.query(`
      SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
        SUM(CASE WHEN status = 'resolved' AND resolved_at >= :today THEN 1 ELSE 0 END) as resolvedToday
      FROM tickets
      WHERE 1=1
      ${where.assigneeId ? 'AND assignee_id = :assigneeId' : ''}
    `, {
      replacements: {
        today: today.toISOString(),
        assigneeId: where.assigneeId
      },
      type: sequelize.QueryTypes.SELECT
    });

    // 按优先级统计 - 单次查询
    const byPriority = await Ticket.findAll({
      where,
      attributes: [
        'priority',
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']
      ],
      group: ['priority'],
      raw: true
    });

    // 按状态统计 - 单次查询
    const byStatus = await Ticket.findAll({
      where,
      attributes: [
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'count']
      ],
      group: ['status'],
      raw: true
    });

    // 优化：工程师负载 - 使用聚合查询替代 N+1
    // 分别统计已分配和处理中的工单数
    const engineerWorkloadRaw = await Ticket.findAll({
      attributes: [
        'assigneeId',
        'status',
        [Sequelize.fn('COUNT', Sequelize.col('id')), 'ticketCount']
      ],
      where: {
        status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] }
      },
      group: ['assigneeId', 'status'],
      raw: true
    });

    // 构建工程师负载映射 - 按状态分组
    const workloadMap = {};
    engineerWorkloadRaw.forEach(item => {
      if (!workloadMap[item.assigneeId]) {
        workloadMap[item.assigneeId] = {
          assigned: 0,
          processing: 0,
          waiting: 0,
          total: 0
        };
      }
      const count = parseInt(item.ticketCount);
      if (item.status === 'assigned') {
        workloadMap[item.assigneeId].assigned = count;
      } else if (item.status === 'processing') {
        workloadMap[item.assigneeId].processing = count;
      } else if (item.status === 'waiting_customer') {
        workloadMap[item.assigneeId].waiting = count;
      }
      workloadMap[item.assigneeId].total += count;
    });

    // 获取所有工程师信息（包括最大工单数配置）
    const engineers = await Engineer.findAll({
      attributes: ['id', 'name', 'status', 'max_tickets'],
      raw: true
    });

    const engineerWorkload = engineers.map(e => {
      const workload = workloadMap[e.id] || { assigned: 0, processing: 0, waiting: 0, total: 0 };
      const maxTickets = e.max_tickets || 10;
      const percent = Math.round((workload.total / maxTickets) * 100);

      return {
        id: e.id,
        name: e.name,
        status: e.status,
        assigned: workload.assigned,
        processing: workload.processing,
        waiting: workload.waiting,
        total: workload.total,
        maxTickets: maxTickets,
        percent: percent
      };
    }).sort((a, b) => b.total - a.total); // 按工单数降序排列

    // 超过两周未关闭的工单统计
    const twoWeeksAgo = dayjs().subtract(14, 'day').toDate();
    const [overdueResult] = await sequelize.query(`
      SELECT
        COUNT(*) as count,
        SUM(CASE WHEN status IN ('pending', 'assigned', 'processing', 'waiting_customer') THEN 1 ELSE 0 END) as openCount
      FROM tickets
      WHERE createdAt < :twoWeeksAgo
      ${where.assigneeId ? 'AND assignee_id = :assigneeId' : ''}
    `, {
      replacements: {
        twoWeeksAgo: twoWeeksAgo.toISOString(),
        assigneeId: where.assigneeId
      },
      type: sequelize.QueryTypes.SELECT
    });

    // 获取超过两周未关闭的工单详情（前10条）
    const overdueTickets = await Ticket.findAll({
      where: {
        ...where,
        createdAt: { [Op.lt]: twoWeeksAgo },
        status: { [Op.in]: ['pending', 'assigned', 'processing', 'waiting_customer'] }
      },
      attributes: ['id', 'title', 'customerName', 'priority', 'status', 'assigneeName', 'createdAt'],
      order: [['createdAt', 'ASC']],
      limit: 10,
      raw: true
    });

    res.json({
      overview: {
        total: parseInt(statsResult.total),
        pending: parseInt(statsResult.pending),
        processing: parseInt(statsResult.processing),
        resolvedToday: parseInt(statsResult.resolvedToday),
        overdueTwoWeeks: parseInt(overdueResult.openCount) || 0
      },
      byPriority: byPriority.reduce((acc, item) => {
        acc[item.priority] = parseInt(item.count);
        return acc;
      }, {}),
      byStatus: byStatus.reduce((acc, item) => {
        acc[item.status] = parseInt(item.count);
        return acc;
      }, {}),
      engineerWorkload,
      overdueTickets: overdueTickets.map(t => ({
        ...t,
        daysOpen: dayjs().diff(dayjs(t.createdAt), 'day')
      })),
      timestamp: now.toISOString()
    });
  } catch (error) {
    console.error('Stats summary error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取趋势数据（最近 7 天）- 优化版本
router.get('/trend', async (req, res) => {
  try {
    const days = 7;
    const startDate = dayjs().subtract(days - 1, 'day').startOf('day').toDate();
    const endDate = dayjs().endOf('day').toDate();

    // 优化：单次查询获取所有数据，在内存中分组
    // 注意：使用下划线字段名（数据库实际字段名）
    const [createdData] = await sequelize.query(`
      SELECT
        DATE(createdAt) as date,
        COUNT(*) as count
      FROM tickets
      WHERE createdAt >= :startDate AND createdAt <= :endDate
      GROUP BY DATE(createdAt)
    `, {
      replacements: { startDate, endDate },
      type: sequelize.QueryTypes.SELECT
    });

    const [resolvedData] = await sequelize.query(`
      SELECT
        DATE(resolved_at) as date,
        COUNT(*) as count
      FROM tickets
      WHERE resolved_at >= :startDate AND resolved_at <= :endDate
      GROUP BY DATE(resolved_at)
    `, {
      replacements: { startDate, endDate },
      type: sequelize.QueryTypes.SELECT
    });

    // 构建日期映射
    const createdMap = {};
    const resolvedMap = {};

    // 处理查询结果
    const createdArray = Array.isArray(createdData) ? createdData : [createdData].filter(Boolean);
    const resolvedArray = Array.isArray(resolvedData) ? resolvedData : [resolvedData].filter(Boolean);

    createdArray.forEach(item => {
      if (item && item.date) {
        createdMap[item.date] = parseInt(item.count);
      }
    });

    resolvedArray.forEach(item => {
      if (item && item.date) {
        resolvedMap[item.date] = parseInt(item.count);
      }
    });

    // 构建趋势数据
    const trend = [];
    for (let i = days - 1; i >= 0; i--) {
      const date = dayjs().subtract(i, 'day');
      const dateStr = date.format('YYYY-MM-DD');

      trend.push({
        date: dateStr,
        created: createdMap[dateStr] || 0,
        resolved: resolvedMap[dateStr] || 0
      });
    }

    res.json(trend);
  } catch (error) {
    console.error('Trend error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 导出工单数据 - 优化版本（流式处理 + 分页）
router.get('/export', async (req, res) => {
  try {
    const { startDate, endDate, format = 'xlsx', userId } = req.query;

    const where = {};
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        where.createdAt[Op.lte] = new Date(endDate + 'T23:59:59');
      }
    }

    // 如果指定了用户ID，需要特殊处理
    let userTicketIds = [];
    if (userId) {
      // 先获取该用户参与回复的所有工单ID
      const userMessages = await Message.findAll({
        where: { senderId: userId },
        attributes: ['ticketId'],
        group: ['ticketId'],
        raw: true
      });
      userTicketIds = userMessages.map(m => m.ticketId);

      where[Op.or] = [
        { assigneeId: userId },
        { id: { [Op.in]: userTicketIds } }
      ];
    }

    const loadCustomerMap = async (tickets) => {
      const customerIds = [...new Set(tickets.map(t => t.customerId).filter(Boolean))];
      if (customerIds.length === 0) return {};

      const rows = await sequelize.query(
        `SELECT id, service_level AS serviceLevel, current_version AS currentVersion
         FROM customers
         WHERE id IN (:customerIds)`,
        {
          replacements: { customerIds },
          type: sequelize.QueryTypes.SELECT
        }
      );

      return rows.reduce((acc, customer) => {
        acc[customer.id] = customer;
        return acc;
      }, {});
    };

    if (format === 'csv') {
      // CSV 格式 - 流式处理
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=tickets_${dayjs().format('YYYYMMDD_HHmmss')}.csv`);

      // 写入 BOM
      res.write('\ufeff');

      // 写入表头
      const headers = ['工单编号', '标题', '客户名称', '问题描述', '优先级', '状态', '负责人',
                       '渠道', '产品线', '产品版本', '服务等级', '产品阶段', '部署区域',
                       '创建时间', '更新时间', '解决时间', '解决方案', '附件图片'];
      res.write(headers.join(',') + '\n');

      // 分页处理
      const PAGE_SIZE = 100;
      let offset = 0;
      let hasMore = true;

      while (hasMore) {
        const tickets = await Ticket.findAll({
          where,
          attributes: ['id', 'title', 'customerName', 'description', 'priority', 'status',
                       'customerId', 'assigneeName', 'channel', 'productLine', 'platformVersion', 'stage', 'deployRegion',
                       'createdAt', 'updatedAt', 'resolvedAt'],
          limit: PAGE_SIZE,
          offset: offset,
          order: [['createdAt', 'DESC']],
          raw: true
        });

        if (tickets.length === 0) break;
        const customerMap = await loadCustomerMap(tickets);

        // 批量获取消息
        const ticketIds = tickets.map(t => t.id);
        const messages = await Message.findAll({
          where: {
            ticketId: { [Op.in]: ticketIds },
            senderType: { [Op.ne]: 'system' },
            visibility: 'public'
          },
          attributes: ['ticketId', 'content'],
          order: [['createdAt', 'DESC']],
          raw: true
        });

        // 按工单分组消息
        const messageMap = {};
        messages.forEach(m => {
          if (!messageMap[m.ticketId]) {
            messageMap[m.ticketId] = [];
          }
          messageMap[m.ticketId].push(m);
        });

        // 处理并写入数据
        for (const ticket of tickets) {
          const ticketMessages = messageMap[ticket.id] || [];
          const lastReply = ticketMessages[0];

          // 提取解决方案
          let solution = lastReply?.content || '';
          const imageUrls = [];
          const imgRegex = /!\[.*?\]\((.*?)\)/g;
          let match;
          while ((match = imgRegex.exec(solution)) !== null) {
            imageUrls.push(match[1]);
          }
          solution = solution.replace(/!\[.*?\]\(.*?\)/g, '[图片]').trim();

          // 处理问题描述
          const description = (ticket.description || '').replace(/!\[.*?\]\(.*?\)/g, '[图片]').trim();
          const customerDetail = customerMap[ticket.customerId] || {};
          const productVersion = ticket.platformVersion || customerDetail.currentVersion || '-';
          const serviceLevel = customerDetail.serviceLevel || '-';
          const productStage = ticket.stage || '-';

          const row = [
            ticket.id,
            escapeCsv(ticket.title),
            escapeCsv(ticket.customerName),
            escapeCsv(description),
            ticket.priority,
            ticket.status,
            ticket.assigneeName || '-',
            ticket.channel,
            ticket.productLine || '-',
            productVersion,
            serviceLevel,
            productStage,
            ticket.deployRegion || '-',
            ticket.createdAt ? dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            ticket.updatedAt ? dayjs(ticket.updatedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            ticket.resolvedAt ? dayjs(ticket.resolvedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            escapeCsv(solution),
            escapeCsv(imageUrls.join(', '))
          ];

          res.write(row.join(',') + '\n');
        }

        hasMore = tickets.length === PAGE_SIZE;
        offset += PAGE_SIZE;
      }

      res.end();
    } else {
      // Excel 格式 - 使用流式处理
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet('工单数据');

      // 设置列宽
      worksheet.columns = [
        { header: '工单编号', key: 'id', width: 25 },
        { header: '标题', key: 'title', width: 30 },
        { header: '客户名称', key: 'customer', width: 15 },
        { header: '问题描述', key: 'description', width: 50 },
        { header: '优先级', key: 'priority', width: 10 },
        { header: '状态', key: 'status', width: 12 },
        { header: '负责人', key: 'assignee', width: 12 },
        { header: '渠道', key: 'channel', width: 10 },
        { header: '产品线', key: 'productLine', width: 15 },
        { header: '产品版本', key: 'productVersion', width: 14 },
        { header: '服务等级', key: 'serviceLevel', width: 12 },
        { header: '产品阶段', key: 'productStage', width: 12 },
        { header: '部署区域', key: 'region', width: 12 },
        { header: '创建时间', key: 'created', width: 20 },
        { header: '更新时间', key: 'updated', width: 20 },
        { header: '解决时间', key: 'resolved', width: 20 },
        { header: '解决方案', key: 'solution', width: 50 },
        { header: '附件图片', key: 'images', width: 30 }
      ];

      // 设置表头样式
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFE0E0E0' }
      };

      // 分页处理
      const PAGE_SIZE = 50; // Excel 每页更小，避免内存问题
      let offset = 0;
      let hasMore = true;
      let rowNum = 2;

      while (hasMore) {
        const tickets = await Ticket.findAll({
          where,
          attributes: ['id', 'title', 'customerName', 'description', 'priority', 'status',
                       'customerId', 'assigneeName', 'channel', 'productLine', 'platformVersion', 'stage', 'deployRegion',
                       'createdAt', 'updatedAt', 'resolvedAt'],
          limit: PAGE_SIZE,
          offset: offset,
          order: [['createdAt', 'DESC']],
          raw: true
        });

        if (tickets.length === 0) break;
        const customerMap = await loadCustomerMap(tickets);

        // 批量获取消息
        const ticketIds = tickets.map(t => t.id);
        const messages = await Message.findAll({
          where: {
            ticketId: { [Op.in]: ticketIds },
            senderType: { [Op.ne]: 'system' },
            visibility: 'public'
          },
          attributes: ['ticketId', 'content'],
          order: [['createdAt', 'DESC']],
          raw: true
        });

        // 按工单分组消息
        const messageMap = {};
        messages.forEach(m => {
          if (!messageMap[m.ticketId]) {
            messageMap[m.ticketId] = [];
          }
          messageMap[m.ticketId].push(m);
        });

        // 添加数据行
        for (const ticket of tickets) {
          const ticketMessages = messageMap[ticket.id] || [];
          const lastReply = ticketMessages[0];

          let solution = lastReply?.content || '';
          const imageUrls = [];
          const imgRegex = /!\[.*?\]\((.*?)\)/g;
          let match;
          while ((match = imgRegex.exec(solution)) !== null) {
            imageUrls.push(match[1]);
          }
          const solutionText = solution.replace(/!\[.*?\]\(.*?\)/g, '').trim();
          const descriptionText = (ticket.description || '').replace(/!\[.*?\]\(.*?\)/g, '[图片]').trim();
          const customerDetail = customerMap[ticket.customerId] || {};
          const productVersion = ticket.platformVersion || customerDetail.currentVersion || '-';
          const serviceLevel = customerDetail.serviceLevel || '-';
          const productStage = ticket.stage || '-';

          worksheet.addRow({
            id: ticket.id,
            title: ticket.title,
            customer: ticket.customerName,
            description: descriptionText,
            priority: ticket.priority,
            status: ticket.status,
            assignee: ticket.assigneeName || '-',
            channel: ticket.channel,
            productLine: ticket.productLine || '-',
            productVersion,
            serviceLevel,
            productStage,
            region: ticket.deployRegion || '-',
            created: ticket.createdAt ? dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            updated: ticket.updatedAt ? dayjs(ticket.updatedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            resolved: ticket.resolvedAt ? dayjs(ticket.resolvedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
            solution: solutionText,
            images: imageUrls.join(', ')
          });

          rowNum++;
        }

        hasMore = tickets.length === PAGE_SIZE;
        offset += PAGE_SIZE;
      }

      // 生成 buffer
      const buffer = await workbook.xlsx.writeBuffer();

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename=tickets_${dayjs().format('YYYYMMDD_HHmmss')}.xlsx`);
      res.send(buffer);
    }
  } catch (error) {
    console.error('Export error:', error);
    res.status(500).json({ error: error.message });
  }
});

// CSV 字段转义辅助函数
function escapeCsv(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('\n') || str.includes('"')) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

module.exports = router;
