const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const axios = require('axios');
const xml2js = require('xml2js');
const { Ticket, Message, Customer } = require('../models');

// 企业微信配置
const CORP_ID = process.env.WECHAT_CORP_ID;
const AGENT_ID = process.env.WECHAT_AGENT_ID;
const SECRET = process.env.WECHAT_SECRET;
const TOKEN = process.env.WECHAT_TOKEN;
const ENCODING_AES_KEY = process.env.WECHAT_ENCODING_AES_KEY;

/**
 * 验证企业微信服务器请求
 */
function verifyWechatSignature(signature, timestamp, nonce, token) {
  const str = [token, timestamp, nonce].sort().join('');
  const sha1 = crypto.createHash('sha1').update(str).digest('hex');
  return sha1 === signature;
}

/**
 * 企业微信消息回调 - 验证 URL
 */
router.get('/wechat', (req, res) => {
  const { msg_signature, timestamp, nonce, echostr } = req.query;
  
  if (verifyWechatSignature(msg_signature, timestamp, nonce, TOKEN)) {
    res.send(echostr);
  } else {
    res.status(403).send('Forbidden');
  }
});

/**
 * 企业微信消息回调 - 接收消息
 */
router.post('/wechat', async (req, res) => {
  try {
    const { msg_signature, timestamp, nonce } = req.query;
    
    // 验证签名
    if (!verifyWechatSignature(msg_signature, timestamp, nonce, TOKEN)) {
      return res.status(403).send('Forbidden');
    }
    
    // 解析 XML 消息
    const xmlData = req.body;
    const message = await parseWechatMessage(xmlData);
    
    if (!message || !message.Content) {
      return res.send('success');
    }
    
    const { FromUserName, Content, CreateTime, MsgType } = message;
    
    console.log(`[Wechat] 收到消息：${FromUserName} - ${Content}`);
    
    // 只处理文本消息
    if (MsgType !== 'text') {
      return res.send('success');
    }
    
    // 查找或创建客户
    let customer = await Customer.findOne({ where: { wechatUserId: FromUserName } });
    if (!customer) {
      // 获取用户信息
      const userInfo = await getWechatUserInfo(FromUserName);
      customer = await Customer.create({
        id: `cust_${FromUserName}`,
        name: userInfo.name || '微信用户',
        wechatUserId: FromUserName,
        stage: 'POC'
      });
    }
    
    // 查找最近 30 分钟内的工单
    const thirtyMinutesAgo = new Date(Date.now() - 30 * 60 * 1000);
    const recentTicket = await Ticket.findOne({
      where: {
        customerId: customer.id,
        channel: 'wechat',
        createdAt: { [require('sequelize').Op.gte]: thirtyMinutesAgo },
        status: { [require('sequelize').Op.notIn]: ['closed', 'resolved'] }
      },
      order: [['createdAt', 'DESC']]
    });
    
    let ticket;
    if (recentTicket) {
      // 追加消息到现有工单
      await Message.create({
        ticketId: recentTicket.id,
        senderType: 'customer',
        senderId: FromUserName,
        senderName: customer.name,
        content: Content,
        sourceChannel: 'wechat',
        visibility: 'public'
      });
      ticket = recentTicket;
      console.log(`[Wechat] 消息追加到工单：${recentTicket.id}`);
    } else {
      // 创建新工单
      const ticketId = `TK-${Date.now()}-${Math.random().toString(36).substr(2, 4).toUpperCase()}`;
      ticket = await Ticket.create({
        id: ticketId,
        title: Content.substring(0, 50) + (Content.length > 50 ? '...' : ''),
        description: Content,
        customerId: customer.id,
        customerName: customer.name,
        channel: 'wechat',
        channelUserId: FromUserName,
        priority: detectPriority(Content),
        status: 'pending',
        stage: customer.stage
      });
      
      // 添加第一条消息
      await Message.create({
        ticketId: ticket.id,
        senderType: 'customer',
        senderId: FromUserName,
        senderName: customer.name,
        content: Content,
        sourceChannel: 'wechat',
        visibility: 'public'
      });
      
      console.log(`[Wechat] 创建新工单：${ticketId}`);
      
      // 发送确认消息
      await sendWechatMessage(FromUserName, `📝 工单已创建\n\n编号：${ticketId}\n标题：${ticket.title}\n\n我们会尽快处理，请稍候。`);
    }
    
    res.send('success');
  } catch (error) {
    console.error('[Wechat Webhook] Error:', error);
    res.send('success'); // 企业微信要求必须返回 success
  }
});

/**
 * 解析企业微信 XML 消息
 */
async function parseWechatMessage(xml) {
  try {
    const parser = new xml2js.Parser({ explicitArray: false });
    const result = await parser.parseStringPromise(xml);
    return result.xml || null;
  } catch (e) {
    console.error('[Wechat Parse] Error:', e.message);
    return null;
  }
}

/**
 * 检测优先级
 */
function detectPriority(text) {
  const urgentKeywords = ['紧急', '故障', '宕机', '崩溃', '无法使用', 'p0', '严重'];
  const highKeywords = ['重要', '尽快', '着急', 'p1', '高优'];
  
  const lowerText = text.toLowerCase();
  if (urgentKeywords.some(kw => lowerText.includes(kw))) return 'P0';
  if (highKeywords.some(kw => lowerText.includes(kw))) return 'P1';
  return 'P2';
}

/**
 * 获取企业微信 Access Token
 */
let cachedToken = null;
let tokenExpiry = 0;

async function getWechatAccessToken() {
  if (cachedToken && Date.now() < tokenExpiry) {
    return cachedToken;
  }
  
  try {
    const response = await axios.get(
      `https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${CORP_ID}&corpsecret=${SECRET}`
    );
    
    if (response.data.access_token) {
      cachedToken = response.data.access_token;
      tokenExpiry = Date.now() + (response.data.expires_in - 300) * 1000;
      return cachedToken;
    }
  } catch (error) {
    console.error('[Wechat Token] Error:', error.message);
  }
  return null;
}

/**
 * 获取用户信息
 */
async function getWechatUserInfo(userId) {
  try {
    const token = await getWechatAccessToken();
    if (!token) return { name: '微信用户' };
    
    const response = await axios.get(
      `https://qyapi.weixin.qq.com/cgi-bin/user/get?access_token=${token}&userid=${userId}`
    );
    
    return {
      name: response.data.name || '微信用户',
      department: response.data.department || []
    };
  } catch (error) {
    console.error('[Wechat User] Error:', error.message);
    return { name: '微信用户' };
  }
}

/**
 * 发送企业微信消息
 */
async function sendWechatMessage(userId, content) {
  try {
    const token = await getWechatAccessToken();
    if (!token) return;
    
    await axios.post(
      `https://qyapi.weixin.qq.com/cgi-bin/message/send?access_token=${token}`,
      {
        touser: userId,
        msgtype: 'text',
        agentid: AGENT_ID,
        text: { content }
      }
    );
    
    console.log(`[Wechat] 消息已发送：${content.substring(0, 30)}...`);
  } catch (error) {
    console.error('[Wechat Send] Error:', error.message);
  }
}

module.exports = router;
