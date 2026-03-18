const express = require('express');
const router = express.Router();
const { Engineer } = require('../models');

// 登录
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    if (!email || !password) {
      return res.status(400).json({ error: '请输入邮箱和密码' });
    }
    
    const engineer = await Engineer.findOne({ where: { email } });
    
    if (!engineer) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }
    
    // 简单密码验证（实际项目应使用 bcrypt）
    if (engineer.password !== password) {
      return res.status(401).json({ error: '邮箱或密码错误' });
    }
    
    // 返回用户信息（不包含密码）
    res.json({
      id: engineer.id,
      name: engineer.name,
      email: engineer.email,
      role: engineer.role,
      status: engineer.status,
      expertise: engineer.expertise,
      maxTickets: engineer.maxTickets
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 获取当前用户信息
router.get('/me', async (req, res) => {
  // 这里应该验证 token，简化处理直接返回
  res.json({ message: '请通过登录获取用户信息' });
});

module.exports = router;
