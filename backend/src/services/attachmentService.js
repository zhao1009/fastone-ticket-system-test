const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Op } = require('sequelize');

const uploadDir = path.join(__dirname, '../../uploads');

function normalizeUploadUrl(url) {
  if (!url) return null;
  const value = String(url).trim();
  if (!value.startsWith('/uploads/')) return null;
  const filename = path.basename(value);
  if (!filename || filename === '.' || filename === '..') return null;
  return `/uploads/${filename}`;
}

function extractMarkdownUploadUrls(text) {
  const urls = new Set();
  if (!text) return [];

  const markdownImageRegex = /!\[[^\]]*]\(([^)]+)\)/g;
  let match;
  while ((match = markdownImageRegex.exec(String(text)))) {
    const normalized = normalizeUploadUrl(match[1]);
    if (normalized) urls.add(normalized);
  }

  return [...urls];
}

function extractAttachmentUploadUrls(attachments) {
  const urls = new Set();
  if (!attachments) return [];

  let parsed = attachments;
  if (typeof parsed === 'string') {
    try {
      parsed = JSON.parse(parsed);
    } catch (_) {
      return [];
    }
  }

  const list = Array.isArray(parsed) ? parsed : [parsed];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    for (const key of ['url', 'thumbnail']) {
      const normalized = normalizeUploadUrl(item[key]);
      if (normalized) urls.add(normalized);
    }
  }

  return [...urls];
}

function extractUploadUrls({ content, attachments }) {
  return [...new Set([
    ...extractMarkdownUploadUrls(content),
    ...extractAttachmentUploadUrls(attachments)
  ])];
}

function filePathFromUrl(fileUrl) {
  const normalized = normalizeUploadUrl(fileUrl);
  if (!normalized) return null;
  return path.join(uploadDir, path.basename(normalized));
}

function getFileMetadata(fileUrl) {
  const filePath = filePathFromUrl(fileUrl);
  const metadata = {
    fileName: path.basename(fileUrl),
    filePath: fileUrl,
    mimeType: null,
    fileSize: null,
    fileHash: null
  };

  if (!filePath || !fs.existsSync(filePath)) {
    return metadata;
  }

  const stat = fs.statSync(filePath);
  const buffer = fs.readFileSync(filePath);
  metadata.fileSize = stat.size;
  metadata.fileHash = crypto.createHash('sha256').update(buffer).digest('hex');

  const ext = path.extname(filePath).toLowerCase();
  const mimeMap = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.bmp': 'image/bmp',
    '.svg': 'image/svg+xml'
  };
  metadata.mimeType = mimeMap[ext] || 'application/octet-stream';

  return metadata;
}

async function isUploadUrlReferenced(fileUrl, { TicketAttachment, Ticket, Message }) {
  const normalized = normalizeUploadUrl(fileUrl);
  if (!normalized) return true;

  const attachmentCount = await TicketAttachment.count({ where: { fileUrl: normalized } });
  if (attachmentCount > 0) return true;

  const escapedLike = `%${normalized.replace(/[%_]/g, '\\$&')}%`;
  const ticketCount = await Ticket.count({
    where: {
      description: {
        [Op.like]: escapedLike
      }
    }
  });
  if (ticketCount > 0) return true;

  const messageCount = await Message.count({
    where: {
      content: {
        [Op.like]: escapedLike
      }
    }
  });

  return messageCount > 0;
}

async function deleteUploadFileIfUnreferenced(fileUrl, models) {
  const normalized = normalizeUploadUrl(fileUrl);
  if (!normalized) return false;

  const referenced = await isUploadUrlReferenced(normalized, models);
  if (referenced) return false;

  const filePath = filePathFromUrl(normalized);
  if (filePath && fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
    return true;
  }

  return false;
}

async function reconcileAttachments({
  TicketAttachment,
  Ticket,
  Message,
  ticketId,
  messageId = null,
  sourceType,
  content,
  attachments
}) {
  const desiredUrls = extractUploadUrls({ content, attachments });
  const where = { ticketId, sourceType };
  if (messageId === null || messageId === undefined) {
    where.messageId = null;
  } else {
    where.messageId = messageId;
  }

  const existing = await TicketAttachment.findAll({ where });
  const existingByUrl = new Map(existing.map(record => [record.fileUrl, record]));
  const desiredSet = new Set(desiredUrls);
  const removedUrls = [];

  for (const record of existing) {
    if (!desiredSet.has(record.fileUrl)) {
      removedUrls.push(record.fileUrl);
      await record.destroy();
    }
  }

  for (const fileUrl of desiredUrls) {
    if (existingByUrl.has(fileUrl)) continue;
    await TicketAttachment.create({
      ticketId,
      messageId,
      sourceType,
      fileUrl,
      ...getFileMetadata(fileUrl)
    });
  }

  for (const fileUrl of removedUrls) {
    await deleteUploadFileIfUnreferenced(fileUrl, { TicketAttachment, Ticket, Message });
  }

  return {
    added: desiredUrls.filter(url => !existingByUrl.has(url)).length,
    removed: removedUrls.length,
    total: desiredUrls.length
  };
}

async function deleteUploadedFileIfUnused(fileUrl, models) {
  return await deleteUploadFileIfUnreferenced(fileUrl, models);
}

async function rebuildAllAttachments({ TicketAttachment, Ticket, Message }) {
  await TicketAttachment.destroy({ where: {} });

  let count = 0;
  const tickets = await Ticket.findAll({ attributes: ['id', 'description'] });
  for (const ticket of tickets) {
    const result = await reconcileAttachments({
      TicketAttachment,
      Ticket,
      Message,
      ticketId: ticket.id,
      messageId: null,
      sourceType: 'ticket_description',
      content: ticket.description
    });
    count += result.total;
  }

  const messages = await Message.findAll({ attributes: ['id', 'ticketId', 'content', 'attachments'] });
  for (const msg of messages) {
    const result = await reconcileAttachments({
      TicketAttachment,
      Ticket,
      Message,
      ticketId: msg.ticketId,
      messageId: msg.id,
      sourceType: 'message_content',
      content: msg.content,
      attachments: msg.attachments
    });
    count += result.total;
  }

  return count;
}

module.exports = {
  normalizeUploadUrl,
  extractUploadUrls,
  reconcileAttachments,
  deleteUploadedFileIfUnused,
  rebuildAllAttachments,
  async removeTicketAttachments(ticketId, models) {
    const { TicketAttachment, Ticket, Message } = models;
    const records = await TicketAttachment.findAll({ where: { ticketId } });
    const urls = [...new Set(records.map(record => record.fileUrl))];
    await TicketAttachment.destroy({ where: { ticketId } });

    let deletedFiles = 0;
    for (const fileUrl of urls) {
      const deleted = await deleteUploadFileIfUnreferenced(fileUrl, { TicketAttachment, Ticket, Message });
      if (deleted) deletedFiles++;
    }

    return {
      removedAttachments: records.length,
      deletedFiles
    };
  }
};
