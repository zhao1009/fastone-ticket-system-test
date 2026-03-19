const express = require('express');
const router = express.Router();
const { Ticket, Message, Customer, Engineer } = require('../models');
const axios = require('axios');

// 飞书 Webhook 接收
router.post('/feishu', async (req, res) => {
  try {
    // 调试：记录所有请求
    console.log('[Feishu Webhook] 收到请求:', JSON.stringify(req.body, null, 2));
    
    const { schema, header, event } = req.body;
    
    // 处理挑战验证 (飞书首次配置 webhook 时会发送 challenge)
    if (header && header.challenge) {
      console.log('[Feishu] 返回 challenge:', header.challenge);
      return res.json({ challenge: header.challenge });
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
    
    // 触发规则：关键词触发 或 @机器人触发
    const triggerKeywords = ['开case', '创建工单', '新建工单', '故障', '报错'];
    const lowerText = text.toLowerCase();
    
    // 检查是否包含触发关键词
    const hasTriggerKeyword = triggerKeywords.some(kw => lowerText.includes(kw.toLowerCase()));
    
    // 检查是否@了机器人（飞书消息中@会显示为 <at id="xxx">用户名</at> 或 @_user_1）
    // 检测任何 @ 提及（包括 @机器人）
    const isMentionBot = text.includes('<at') || text.includes('@_user') || /^@\w+/.test(text);
    
    console.log(`[Feishu Debug] 原始消息: "${text}"`);
    console.log(`[Feishu Debug] 包含<at: ${text.includes('<at')}, 包含@_user: ${text.includes('@_user')}, 正则匹配: ${/^@\w+/.test(text)}`);
    console.log(`[Feishu Debug] 关键词匹配: ${hasTriggerKeyword}, @匹配: ${isMentionBot}`);
    
    // 只有满足触发条件才创建工单
    if (!hasTriggerKeyword && !isMentionBot) {
      console.log(`[Feishu] 消息不包含触发条件，忽略`);
      return res.json({ code: 0, msg: 'ok' });
    }
    
    console.log(`[Feishu] 触发条件满足 - 关键词: ${hasTriggerKeyword}, @机器人: ${isMentionBot}`);
    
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
    
    // 【已修改】取消30分钟追加机制，每次触发都创建新工单
    // 生成格式化时间戳: YYYYMMDDHHmmss
    const now = new Date()
    const timestamp = now.getFullYear().toString() +
                     String(now.getMonth() + 1).padStart(2, '0') +
                     String(now.getDate()).padStart(2, '0') +
                     String(now.getHours()).padStart(2, '0') +
                     String(now.getMinutes()).padStart(2, '0') +
                     String(now.getSeconds()).padStart(2, '0')
    const randomCode = Math.random().toString(36).substr(2, 4).toUpperCase()
    const ticketId = `TK-${timestamp}-${randomCode}`;
    
    const ticket = await Ticket.create({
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
