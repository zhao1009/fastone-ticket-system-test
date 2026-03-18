const express = require('express');
const router = express.Router();
const { Ticket, Message, Engineer } = require('../models');
const { Op } = require('sequelize');
const dayjs = require('dayjs');
const xlsx = require('xlsx');
const ExcelJS = require('exceljs');
const fs = require('fs');
const path = require('path');

// 获取统计数据
router.get('/summary', async (req, res) => {
  try {
    const { userId, userRole } = req.query;
    const now = new Date();
    const today = dayjs(now).startOf('day').toDate();
    const thisWeek = dayjs(now).startOf('week').toDate();
    
    // 构建查询条件
    const where = {};
    const whereToday = { resolvedAt: { [Op.gte]: today } };
    
    // 如果是工程师（非管理员），只能看到自己的工单统计
    if (userId && userRole !== 'admin' && userRole !== 'super_admin') {
      where.assigneeId = userId;
      whereToday.assigneeId = userId;
    }
    
    // 工单统计
    const totalTickets = await Ticket.count({ where });
    const pendingTickets = await Ticket.count({ where: { ...where, status: 'pending' } });
    const processingTickets = await Ticket.count({ where: { ...where, status: 'processing' } });
    const resolvedToday = await Ticket.count({
      where: {
        ...whereToday,
        status: 'resolved'
      }
    });
    
    // 按优先级统计
    const byPriority = await Ticket.findAll({
      where,
      attributes: ['priority', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']],
      group: ['priority']
    });
    
    // 按状态统计
    const byStatus = await Ticket.findAll({
      where,
      attributes: ['status', [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']],
      group: ['status']
    });
    
    // 工程师负载
    const engineers = await Engineer.findAll({
      attributes: ['id', 'name', 'status']
    });
    
    const engineerWorkload = await Promise.all(engineers.map(async (e) => {
      const ticketCount = await Ticket.count({
        where: {
          assigneeId: e.id,
          status: { [Op.in]: ['assigned', 'processing', 'waiting_customer'] }
        }
      });
      return {
        id: e.id,
        name: e.name,
        status: e.status,
        tickets: ticketCount
      };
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

// 导出工单数据
router.get('/export', async (req, res) => {
  try {
    const { startDate, endDate, format = 'xlsx', userId, customer, assignee, priority, status, stage } = req.query;
    
    // 构建时间范围查询条件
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
    
    // 添加筛选条件
    if (customer) where.customerId = customer;
    if (assignee) where.assigneeId = assignee;
    if (priority) where.priority = priority;
    if (status) where.status = status;
    if (stage) where.stage = stage;
    
    // 如果指定了用户ID，只导出该用户相关的工单（分配的或参与回复的）
    if (userId) {
      where[Op.or] = [
        { assigneeId: userId },
        // 通过消息关联的工单会在后面过滤
      ];
    }
    
    // 查询工单数据，包含消息记录
    let tickets = await Ticket.findAll({
      where,
      include: [
        { 
          model: Message, 
          as: 'messages',
          order: [['createdAt', 'ASC']]
        },
        { model: Engineer, as: 'assignee', attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    
    // 如果指定了用户ID，还需要过滤出该用户参与回复的工单
    if (userId) {
      // 获取该用户参与回复的所有工单ID
      const userMessages = await Message.findAll({
        where: { senderId: userId },
        attributes: ['ticketId'],
        group: ['ticketId']
      });
      const userTicketIds = userMessages.map(m => m.ticketId);
      
      // 合并：分配的工单 + 参与回复的工单
      tickets = tickets.filter(t => 
        t.assigneeId === userId || userTicketIds.includes(t.id)
      );
    }
    
    // 处理数据
    const exportData = tickets.map(ticket => {
      // 找到关闭时的回复（最后一条非系统消息）
      const closingMessages = ticket.messages?.filter(m => 
        m.senderType !== 'system' && m.visibility === 'public'
      ) || [];
      
      const lastReply = closingMessages.length > 0 
        ? closingMessages[closingMessages.length - 1] 
        : null;
      
      // 提取解决方案（最后回复的内容，去除 markdown 图片语法）
      let solution = lastReply?.content || '';
      // 提取图片 URL
      const imageUrls = [];
      const imgRegex = /!\[.*?\]\((.*?)\)/g;
      let match;
      while ((match = imgRegex.exec(solution)) !== null) {
        imageUrls.push(match[1]);
      }
      // 移除 markdown 图片语法，保留纯文本
      solution = solution.replace(/!\[.*?\]\(.*?\)/g, '[图片]').trim();
      
      return {
        '工单编号': ticket.id,
        '标题': ticket.title,
        '客户名称': ticket.customerName,
        '问题描述': ticket.description,
        '优先级': ticket.priority,
        '状态': ticket.status,
        '负责人': ticket.assigneeName || '-',
        '渠道': ticket.channel,
        '产品线': ticket.productLine || '-',
        '部署区域': ticket.deployRegion || '-',
        '创建时间': ticket.createdAt ? dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm:ss') : '-',
        '更新时间': ticket.updatedAt ? dayjs(ticket.updatedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
        '解决时间': ticket.resolvedAt ? dayjs(ticket.resolvedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
        '解决方案': solution,
        '附件图片': imageUrls.join(', ')
      };
    });
    
    if (format === 'csv') {
      // CSV 格式
      const headers = Object.keys(exportData[0] || {});
      let csv = '\ufeff' + headers.join(',') + '\n'; // BOM for Excel Chinese support
      
      exportData.forEach(row => {
        const values = headers.map(h => {
          let val = row[h] || '';
          // 处理包含逗号或换行符的字段
          if (typeof val === 'string' && (val.includes(',') || val.includes('\n') || val.includes('"'))) {
            val = '"' + val.replace(/"/g, '""') + '"';
          }
          return val;
        });
        csv += values.join(',') + '\n';
      });
      
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename=tickets_${dayjs().format('YYYYMMDD_HHmmss')}.csv`);
      res.send(csv);
    } else {
      // Excel 格式 - 使用 exceljs 支持图片嵌入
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
      
      // 添加数据行
      for (let i = 0; i < tickets.length; i++) {
        const ticket = tickets[i];
        const rowNum = i + 2; // 从第2行开始（第1行是表头）
        
        // 找到关闭时的回复
        const closingMessages = ticket.messages?.filter(m => 
          m.senderType !== 'system' && m.visibility === 'public'
        ) || [];
        
        const lastReply = closingMessages.length > 0 
          ? closingMessages[closingMessages.length - 1] 
          : null;
        
        // 提取解决方案和图片
        let solution = lastReply?.content || '';
        const imageUrls = [];
        const imgRegex = /!\[.*?\]\((.*?)\)/g;
        let match;
        while ((match = imgRegex.exec(solution)) !== null) {
          imageUrls.push(match[1]);
        }
        // 移除 markdown 图片语法，保留纯文本
        const solutionText = solution.replace(/!\[.*?\]\(.*?\)/g, '').trim();
        
        // 提取问题描述中的图片
        const descImageUrls = [];
        const descImgRegex = /!\[.*?\]\((.*?)\)/g;
        let descMatch;
        while ((descMatch = descImgRegex.exec(ticket.description || '')) !== null) {
          descImageUrls.push(descMatch[1]);
        }
        // 移除 markdown 图片语法的问题描述文本
        const descriptionText = (ticket.description || '').replace(/!\[.*?\]\(.*?\)/g, '[图片]').trim();
        
        // 添加行数据
        const row = worksheet.addRow({
          id: ticket.id,
          title: ticket.title,
          customer: ticket.customerName,
          description: descriptionText,
          priority: ticket.priority,
          status: ticket.status,
          assignee: ticket.assigneeName || '-',
          channel: ticket.channel,
          productLine: ticket.productLine || '-',
          region: ticket.deployRegion || '-',
          created: ticket.createdAt ? dayjs(ticket.createdAt).format('YYYY-MM-DD HH:mm:ss') : '-',
          updated: ticket.updatedAt ? dayjs(ticket.updatedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
          resolved: ticket.resolvedAt ? dayjs(ticket.resolvedAt).format('YYYY-MM-DD HH:mm:ss') : '-',
          solution: solutionText,
          images: imageUrls.join(', ')
        });
        
        // 设置行高，为图片预留空间
        row.height = 60;
        
        // 尝试嵌入问题描述中的图片
        if (descImageUrls.length > 0) {
          for (let j = 0; j < descImageUrls.length && j < 2; j++) { // 最多2张图片
            const imgUrl = descImageUrls[j];
            if (imgUrl && imgUrl.startsWith('/uploads/')) {
              const imgPath = path.join(__dirname, '../../', imgUrl);
              if (fs.existsSync(imgPath)) {
                try {
                  const imageId = workbook.addImage({
                    filename: imgPath,
                    extension: path.extname(imgPath).substring(1) || 'png',
                  });
                  
                  // 在问题描述列嵌入图片
                  worksheet.addImage(imageId, {
                    tl: { col: 3 + j * 0.5, row: rowNum - 1 },
                    br: { col: 3.5 + j * 0.5, row: rowNum },
                    editAs: 'oneCell'
                  });
                } catch (e) {
                  console.error('Embed image error:', e);
                }
              }
            }
          }
        }
        
        // 尝试嵌入解决方案中的图片
        if (imageUrls.length > 0) {
          for (let j = 0; j < imageUrls.length && j < 2; j++) { // 最多2张图片
            const imgUrl = imageUrls[j];
            if (imgUrl && imgUrl.startsWith('/uploads/')) {
              const imgPath = path.join(__dirname, '../../', imgUrl);
              if (fs.existsSync(imgPath)) {
                try {
                  const imageId = workbook.addImage({
                    filename: imgPath,
                    extension: path.extname(imgPath).substring(1) || 'png',
                  });
                  
                  // 在解决方案列嵌入图片
                  worksheet.addImage(imageId, {
                    tl: { col: 13 + j * 0.5, row: rowNum - 1 },
                    br: { col: 13.5 + j * 0.5, row: rowNum },
                    editAs: 'oneCell'
                  });
                } catch (e) {
                  console.error('Embed image error:', e);
                }
              }
            }
          }
        }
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

module.exports = router;
