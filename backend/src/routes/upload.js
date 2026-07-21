const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { Ticket, Message, TicketAttachment } = require('../models');
const attachmentService = require('../services/attachmentService');

// 确保上传目录存在
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// 配置 multer
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, 'image-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  },
  fileFilter: (req, file, cb) => {
    // 只允许图片
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传图片文件'));
    }
  }
});

// 上传图片
router.post('/', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: '没有上传文件' });
    }
    
    // 返回文件访问 URL
    const fileUrl = `/uploads/${req.file.filename}`;
    res.json({
      url: fileUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 删除未被工单/回复引用的上传图片
router.delete('/:filename', async (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const fileUrl = `/uploads/${filename}`;
    const deleted = await attachmentService.deleteUploadedFileIfUnused(fileUrl, {
      Ticket,
      Message,
      TicketAttachment
    });

    res.json({
      success: true,
      deleted,
      message: deleted ? '图片已删除' : '图片仍被引用或文件不存在，未删除'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
