const express = require('express');
const router = express.Router();
const { Ticket, Message, TicketAttachment, Engineer, Customer } = require('../models');
const attachmentService = require('../services/attachmentService');
const { Op } = require('sequelize');

// 获取工单列表
router.get('/', async (req, res) => {
  try {
    const { status, assigneeId, priority, search, searchField = 'all', startDate, endDate, page = 1, limit = 20, userId, userRole } = req.query;
    
    console.log('Search params:', { search, searchField, status, priority, startDate, endDate });
    const where = {};
    
    // 如果是工程师（非管理员），只能看到自己的工单
    if (userId && userRole !== 'admin' && userRole !== 'super_admin') {
      where.assigneeId = userId;
    } else if (assigneeId) {
      where.assigneeId = assigneeId;
    }
    
    if (status) where.status = status;
    if (priority) where.priority = priority;
    
    // 时间范围筛选
    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) {
        where.createdAt[Op.gte] = new Date(startDate);
      }
      if (endDate) {
        where.createdAt[Op.lte] = new Date(endDate + 'T23:59:59');
      }
    }
    
    // 搜索功能：支持指定字段或全部字段搜索
    if (search) {
      const searchConditions = [];
      
      if (searchField === 'all' || searchField === 'id') {
        searchConditions.push({ id: { [Op.like]: `%${search}%` } });
      }
      if (searchField === 'all' || searchField === 'title') {
        searchConditions.push({ title: { [Op.like]: `%${search}%` } });
      }
      if (searchField === 'all' || searchField === 'customerName') {
        searchConditions.push({ customerName: { [Op.like]: `%${search}%` } });
      }
      if (searchField === 'all' || searchField === 'assigneeName') {
        searchConditions.push({ assigneeName: { [Op.like]: `%${search}%` } });
      }
      
      if (searchConditions.length > 0) {
        where[Op.or] = searchConditions;
      }
    }
    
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
        { model: TicketAttachment, as: 'attachments' },
        { model: Engineer, as: 'assignee', attributes: ['id', 'name', 'email'] }
      ]
    });
    
    if (!ticket) {
      return res.status(404).json({ error: 'Ticket not found' });
    }
    
    // 获取客户详细信息
    let customerDetail = null;
    if (ticket.customerId) {
      customerDetail = await Customer.findByPk(ticket.customerId);
    }
    
    const result = ticket.toJSON();
    if (customerDetail) {
      result.customerDetail = customerDetail;
    }
    
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 创建工单
router.post('/', async (req, res) => {
  try {
    const { customerId, customerName, channel, channelUserId, assigneeId, assigneeName } = req.body;
    
    let ticketData = { ...req.body };
    
    // 如果提供了客户ID，从飞书文档获取客户信息并自动填充
    if (customerId) {
      const customer = await Customer.findByPk(customerId);
      
      if (customer) {
        // 自动填充客户相关信息
        ticketData.customerName = customer.name;
        ticketData.stage = customer.stage;
        ticketData.deployRegion = customer.deployRegion;
        ticketData.platformVersion = customer.currentVersion || customer.platformVersion;
        
        // 如果工单没有指定产品线，使用客户的产品线
        if (!ticketData.productLine && customer.productLines && customer.productLines.length > 0) {
          ticketData.productLine = customer.productLines[0];
        }
        
        console.log(`[CreateTicket] 自动填充客户信息: ${customer.name}, 阶段: ${customer.stage}, 区域: ${customer.deployRegion}`);
      } else {
        // 客户不存在，尝试用customerName查找
        if (customerName) {
          const customerByName = await Customer.findByName(customerName);
          if (customerByName) {
            ticketData.customerId = customerByName.id;
            ticketData.customerName = customerByName.name;
            ticketData.stage = customerByName.stage;
            ticketData.deployRegion = customerByName.deployRegion;
            ticketData.platformVersion = customerByName.currentVersion || customerByName.platformVersion;
            
            if (!ticketData.productLine && customerByName.productLines && customerByName.productLines.length > 0) {
              ticketData.productLine = customerByName.productLines[0];
            }
            
            console.log(`[CreateTicket] 通过名称匹配客户: ${customerByName.name}`);
          }
        }
      }
    } else if (customerName) {
      // 没有customerId但有customerName，尝试查找
      const customer = await Customer.findByName(customerName);
      if (customer) {
        ticketData.customerId = customer.id;
        ticketData.customerName = customer.name;
        ticketData.stage = customer.stage;
        ticketData.deployRegion = customer.deployRegion;
        ticketData.platformVersion = customer.currentVersion || customer.platformVersion;
        
        if (!ticketData.productLine && customer.productLines && customer.productLines.length > 0) {
          ticketData.productLine = customer.productLines[0];
        }
        
        console.log(`[CreateTicket] 通过名称匹配客户: ${customer.name}`);
      }
    }
    
    // 如果指定了工程师，状态设为 assigned
    if (assigneeId) {
      ticketData.status = 'assigned';
      ticketData.assignedAt = new Date();
    }
    
    const ticket = await Ticket.create(ticketData);
    await attachmentService.reconcileAttachments({
      TicketAttachment,
      Ticket,
      Message,
      ticketId: ticket.id,
      messageId: null,
      sourceType: 'ticket_description',
      content: ticket.description
    });
    
    // 返回创建的工单，包含客户详情
    const result = ticket.toJSON();
    if (ticketData.customerId) {
      const customerDetail = await Customer.findByPk(ticketData.customerId);
      if (customerDetail) {
        result.customerDetail = customerDetail;
      }
    }
    
    res.status(201).json(result);
  } catch (error) {
    console.error('Create ticket error:', error);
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
    const { content, senderId, senderName, senderType = 'engineer', visibility = 'public', attachments, closeTicket } = req.body;
    
    const messageData = {
      ticketId: req.params.id,
      senderType,
      senderId,
      senderName,
      content,
      visibility,
      sourceChannel: 'system'
    };
    
    // 如果有附件，保存到 attachments 字段
    if (attachments && attachments.length > 0) {
      messageData.attachments = attachments;
    }
    
    const message = await Message.create(messageData);
    await attachmentService.reconcileAttachments({
      TicketAttachment,
      Ticket,
      Message,
      ticketId: req.params.id,
      messageId: message.id,
      sourceType: 'message_content',
      content: message.content,
      attachments: message.attachments
    });
    
    // 获取工单信息
    const ticket = await Ticket.findByPk(req.params.id);
    
    if (ticket) {
      const updateData = {};
      
      // 如果需要关闭工单
      if (closeTicket) {
        updateData.status = 'closed';
      }
      // 如果被分配的工程师回复，且状态是 assigned，改为 processing
      else if (ticket.assigneeId === senderId && ticket.status === 'assigned') {
        updateData.status = 'processing';
      }
      // 如果工单是 pending 状态（未分配），改为 processing
      else if (ticket.status === 'pending') {
        updateData.status = 'processing';
      }
      
      if (Object.keys(updateData).length > 0) {
        await ticket.update(updateData);
      }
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
    const attachmentRecords = await TicketAttachment.findAll({ where: { ticketId: req.params.id } });
    const fileUrls = [...new Set(attachmentRecords.map(record => record.fileUrl))];
    await TicketAttachment.destroy({ where: { ticketId: req.params.id } });
    await Message.destroy({ where: { ticketId: req.params.id } });
    await ticket.destroy();
    for (const fileUrl of fileUrls) {
      await attachmentService.deleteUploadedFileIfUnused(fileUrl, {
        TicketAttachment,
        Ticket,
        Message
      });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;

// 注意：/customers 路由需要在 app.js 中单独注册，避免被 /:id 路由拦截
