const express = require('express');
const router = express.Router();
const { Ticket, Message, Customer, Engineer } = require('../models');
const axios = require('axios');

// 飞书 Webhook 接收
router.post('/feishu', async (req, res) => {
  try {
    const { schema, header, event } = req.body;
    
    // 处理挑战验证
    if (header && header.token === process.env.FEISHU_VERIFICATION_TOKEN) {
      if (header.challenge) {
        return res.json({ challenge: header.challenge });
      }
    }
    
    if (!event || !event.message) {
      return res.status(400).json({ error: 'Invalid event' });
    }
    
    const messageData = event.message;
    const content = JSON.parse(messageData.content || '{}');
    const text = content.text || '';
    
    if (!text) {
      return res.json({ code: 0, msg: 'ok' });
    }
    
    // 获取发送者信息
    const senderId = messageData.sender?.sender_id?.union_id || messageData.sender?.sender_id?.open_id || 'unknown';
    const senderName = messageData.sender?.sender_name || '未知用户';
    const sessionId = messageData.chat_id || senderId;
    const chatType = messageData.chat_type || 'p2p';
    
    console.log(`[Feishu] 收到消息：${senderId} - ${text}`);
    
    // 查找或创建客户
    let customer = await Customer.findOne({ where: { feishuUserId: senderId } });
    if (!customer) {
      customer = await Customer.create({
        id: `cust_${senderId}`,
        name: senderName,
        feishuUserId: senderId,
        stage: 'POC'
      });
    }
    
    // 查找最近 30 分钟内的工单
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const recentTicket = await Ticket.findOne({
      where: {
        customerId: customer.id,
        channel: 'feishu',
        sessionId: sessionId,
        createdAt: { [require('sequelize').Op.gte]: thirtyMinutesAgo },
        status: { [require('sequelize').Op.notIn'): ['closed', 'resolved'] }
      },
      order: [['createdAt', 'DESC']]
    });
    
    let ticket;
    if (recentTicket) {
      // 追加消息到现有工单
      await Message.create({
        ticketId: recentTicket.id,
        senderType: 'customer',
        senderId: senderId,
        senderName: senderName,
        content: text,
        sourceChannel: 'feishu',
        visibility: 'public'
      });
      ticket = recentTicket;
      console.log(`[Feishu] 消息追加到工单：${recentTicket.id}`);
    } else {
      // 创建新工单
      const ticketId = `TK-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
      ticket = await Ticket.create({
        id: ticketId,
        title: text.substring(0, 50) + (text.length > 50 ? '...' : ''),
        description: text,
        customerId: customer.id,
        customerName: customer.name,
        channel: 'feishu',
        channelUserId: senderId,
        sessionId: sessionId,
        priority: detectPriority(text),
        status: 'pending',
        stage: customer.stage
      });
      
      // 添加第一条消息
      await Message.create({
        ticketId: ticket.id,
        senderType: 'customer',
        senderId: senderId,
        senderName: senderName,
        content: text,
        sourceChannel: 'feishu',
        visibility: 'public'
      });
      
      console.log(`[Feishu] 创建新工单：${ticketId}`);
      
      // 发送确认消息
      await sendFeishuMessage(sessionId, chatType, `📝 工单已创建\n\n编号：${ticketId}\n标题：${ticket.title}\n\n我们会尽快处理，请稍候。`);
    }
    
    res.json({ code: 0, data: { ticket_id: ticket.id } });
  } catch (error) {
    console.error('[Feishu Webhook] Error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 检测优先级
function detectPriority(text) {
  const urgentKeywords = ['紧急', '故障', '宕机', '崩溃', '无法使用', 'p0', '严重'];
  const highKeywords = ['重要', '尽快', '着急', 'p1', '高优'];
  
  const lowerText = text.toLowerCase();
  if (urgentKeywords.some(kw => lowerText.includes(kw))) return 'P0';
  if (highKeywords.some(kw => lowerText.includes(kw))) return 'P1';
  return 'P2';
}

// 发送飞书消息
async function sendFeishuMessage(sessionId, chatType, text) {
  try {
    const appAccessToken = await getFeishuAppAccessToken();
    const url = 'https://open.feishu.cn/open-apis/im/v1/messages';
    
    const body = {
      receive_id: sessionId,
      msg_type: 'text',
      content: JSON.stringify({ text })
    };
    
    await axios.post(url, body, {
      headers: {
        'Authorization': `Bearer ${appAccessToken}`,
        'Content-Type': 'application/json'
      },
      params: { receive_id_type: chatType === 'group' ? 'chat_id' : 'open_id' }
    });
    
    console.log(`[Feishu] 消息已发送：${text.substring(0, 30)}...`);
  } catch (error) {
    console.error('[Feishu Send] Error:', error.message);
  }
}

// 获取飞书 App Access Token
let cachedToken = null;
let tokenExpiry = 0;

async function getFeishuAppAccessToken() {
  if (cachedToken && Date.now() < tokenExpiry) {
    return cachedToken;
  }
  
  try {
    const response = await axios.post(
      'https://open.feishu.cn/open-apis/auth/v3/app_access_token/internal',
      {
        app_id: process.env.FEISHU_APP_ID,
        app_secret: process.env.FEISHU_APP_SECRET
      },
      { headers: { 'Content-Type': 'application/json' } }
    );
    
    cachedToken = response.data.app_access_token;
    tokenExpiry = Date.now() + (response.data.expire - 300) * 1000;
    
    return cachedToken;
  } catch (error) {
    console.error('[Feishu Token] Error:', error.message);
    return '';
  }
}

module.exports = router;
