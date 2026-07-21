const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Ticket, Message, TicketAttachment, Customer } = require('../models');
const attachmentService = require('../services/attachmentService');

const router = express.Router();

const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'external-case-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 10
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传图片文件'));
    }
  }
});
const uploadScreenshots = upload.array('screenshots', 10);

function requireExternalApiToken(req, res, next) {
  const configuredToken = process.env.EXTERNAL_CASE_API_TOKEN;
  if (!configuredToken) return next();

  const authHeader = req.get('authorization') || '';
  const bearerToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const apiKey = req.get('x-api-key') || '';

  if (bearerToken === configuredToken || apiKey === configuredToken) {
    return next();
  }

  return res.status(401).json({ error: 'Unauthorized external case API request' });
}

function parseJsonField(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value !== 'string') return value;
  try {
    return JSON.parse(value);
  } catch (_) {
    return fallback;
  }
}

function normalizeList(value) {
  const parsed = parseJsonField(value, value);
  if (!parsed) return [];
  if (Array.isArray(parsed)) return parsed.filter(Boolean).map(String);
  return String(parsed)
    .split(/[,，\n]/)
    .map(item => item.trim())
    .filter(Boolean);
}

function cleanText(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function normalizePriority(value) {
  const priority = cleanText(value) || 'P2';
  return ['P0', 'P1', 'P2', 'P3'].includes(priority) ? priority : 'P2';
}

function buildTitle({ title, product, customerName, category }) {
  if (title) return title;
  const parts = [product, customerName, category].filter(Boolean);
  return parts.length > 0 ? `[外部提交] ${parts.join(' - ')}` : '[外部提交] 新案例';
}

function buildDescription({ body, customerInfo, screenshotUrls }) {
  const lines = [
    '### 外部提交信息',
    `- 用户类型：${customerInfo.customerType || '-'}`,
    `- 客户名称：${customerInfo.customerName || '-'}`,
    `- 客户邮箱：${customerInfo.customerEmail || '-'}`,
    `- 联系人：${customerInfo.contactName || '-'}`,
    `- 联系电话：${customerInfo.contactPhone || '-'}`,
    `- 企业名称：${customerInfo.companyName || '-'}`,
    `- 外部用户 ID：${customerInfo.externalUserId || '-'}`,
    '',
    '### 问题描述',
    body || '-'
  ];

  if (screenshotUrls.length > 0) {
    lines.push('', '### 截图附件');
    screenshotUrls.forEach((url, index) => {
      lines.push(`![screenshot-${index + 1}](${url})`);
    });
  }

  return lines.join('\n');
}

async function findLinkedCustomer({ customerId, customerName, companyName }) {
  if (customerId) {
    const customer = await Customer.findByPk(customerId);
    if (customer) return customer;
  }

  const name = customerName || companyName;
  if (name) {
    return await Customer.findByName(name);
  }

  return null;
}

function firstProductLine(productLines) {
  if (!productLines) return null;
  if (Array.isArray(productLines)) return productLines[0] || null;
  return String(productLines).split(/[,，;]/).map(item => item.trim()).filter(Boolean)[0] || null;
}

function handleScreenshotsUpload(req, res, next) {
  uploadScreenshots(req, res, (error) => {
    if (!error) return next();
    return res.status(400).json({ error: error.message });
  });
}

router.post('/cases', requireExternalApiToken, handleScreenshotsUpload, async (req, res) => {
  try {
    const body = req.body || {};
    const files = req.files || [];

    const product = cleanText(body.product || body.productLine);
    const category = cleanText(body.category || body.questionCategory || body.eventType);
    const description = cleanText(body.description || body.problemDescription);
    const customerType = cleanText(body.customerType || body.userType || 'enterprise');
    const customerInfoInput = parseJsonField(body.customerInfo, {}) || {};

    const customerInfo = {
      ...customerInfoInput,
      customerType,
      customerName: cleanText(body.customerName || body.name || customerInfoInput.customerName || customerInfoInput.name),
      companyName: cleanText(body.companyName || customerInfoInput.companyName),
      customerEmail: cleanText(body.customerEmail || body.email || customerInfoInput.customerEmail || customerInfoInput.email),
      contactName: cleanText(body.contactName || customerInfoInput.contactName),
      contactPhone: cleanText(body.contactPhone || body.phone || customerInfoInput.contactPhone || customerInfoInput.phone),
      externalUserId: cleanText(body.externalUserId || customerInfoInput.externalUserId)
    };

    const displayCustomerName = customerType === 'personal'
      ? (customerInfo.customerName || customerInfo.customerEmail || '个人用户')
      : (customerInfo.companyName || customerInfo.customerName || '企业用户');

    if (!product) {
      return res.status(400).json({ error: 'product is required' });
    }
    if (!description) {
      return res.status(400).json({ error: 'description is required' });
    }
    if (!customerInfo.customerEmail) {
      return res.status(400).json({ error: 'customerEmail is required' });
    }

    const fileUrls = files.map(file => `/uploads/${file.filename}`);
    const providedUrls = normalizeList(body.screenshotUrls || body.attachments)
      .map(attachmentService.normalizeUploadUrl)
      .filter(Boolean);
    const screenshotUrls = [...new Set([...fileUrls, ...providedUrls])];

    const linkedCustomer = await findLinkedCustomer({
      customerId: cleanText(body.customerId),
      customerName: displayCustomerName,
      companyName: customerInfo.companyName
    });

    const ticketData = {
      title: buildTitle({
        title: cleanText(body.title),
        product,
        customerName: displayCustomerName,
        category
      }),
      description: buildDescription({
        body: description,
        customerInfo: {
          ...customerInfo,
          customerName: displayCustomerName
        },
        screenshotUrls
      }),
      customerId: linkedCustomer?.id || null,
      customerName: linkedCustomer?.name || displayCustomerName,
      channel: 'web',
      channelUserId: customerInfo.externalUserId || customerInfo.customerEmail,
      priority: normalizePriority(body.priority),
      status: 'pending',
      stage: linkedCustomer?.stage || cleanText(body.stage) || null,
      productLine: product || firstProductLine(linkedCustomer?.productLines),
      platformVersion: linkedCustomer?.currentVersion || cleanText(body.platformVersion) || null,
      deployRegion: linkedCustomer?.deployRegion || cleanText(body.deployRegion) || null,
      category: category || null
    };

    const ticket = await Ticket.create(ticketData);
    const attachmentResult = await attachmentService.reconcileAttachments({
      TicketAttachment,
      Ticket,
      Message,
      ticketId: ticket.id,
      messageId: null,
      sourceType: 'ticket_description',
      content: ticket.description
    });

    return res.status(201).json({
      success: true,
      ticketId: ticket.id,
      ticket: ticket.toJSON(),
      attachments: {
        urls: screenshotUrls,
        indexed: attachmentResult.total
      }
    });
  } catch (error) {
    console.error('[ExternalCases] create case error:', error);
    return res.status(500).json({ error: error.message });
  }
});

module.exports = router;
