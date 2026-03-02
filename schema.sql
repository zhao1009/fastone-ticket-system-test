-- 客户案例工单系统 - 数据库初始化脚本
-- 执行: mysql -u root -p < init.sql

CREATE DATABASE IF NOT EXISTS ticket_system 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE ticket_system;

-- ============================================
-- 1. 工程师表 (engineers)
-- ============================================
CREATE TABLE engineers (
    id VARCHAR(64) PRIMARY KEY COMMENT '工程师ID',
    name VARCHAR(128) NOT NULL COMMENT '姓名',
    email VARCHAR(128) UNIQUE COMMENT '邮箱',
    phone VARCHAR(32) COMMENT '电话',
    avatar_url VARCHAR(255) COMMENT '头像URL',
    
    -- 工作状态
    status ENUM('active', 'busy', 'offline', 'vacation') DEFAULT 'active' 
        COMMENT '工作状态：活跃/忙碌/离线/休假',
    max_tickets INT DEFAULT 10 COMMENT '最大并发工单数',
    current_tickets INT DEFAULT 0 COMMENT '当前处理中工单数',
    
    -- 技能标签 (JSON数组)
    expertise JSON COMMENT '专长产品线 ["数据中台", "AI平台"]',
    regions JSON COMMENT '负责区域 ["华北", "华东"]',
    
    -- 权限角色
    role ENUM('engineer', 'senior', 'admin', 'super_admin') DEFAULT 'engineer'
        COMMENT '角色：工程师/高级工程师/管理员/超级管理员',
    
    -- 统计字段
    total_resolved INT DEFAULT 0 COMMENT '累计解决工单数',
    avg_response_time INT COMMENT '平均响应时间(分钟)',
    satisfaction_score DECIMAL(2,1) COMMENT '满意度评分(1-5)',
    
    -- 时间戳
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    last_login_at TIMESTAMP NULL COMMENT '最后登录时间',
    
    INDEX idx_status (status),
    INDEX idx_role (role)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工程师表';

-- ============================================
-- 2. 客户表 (customers)
-- ============================================
CREATE TABLE customers (
    id VARCHAR(64) PRIMARY KEY COMMENT '客户唯一标识',
    name VARCHAR(128) NOT NULL COMMENT '客户名称',
    industry VARCHAR(64) COMMENT '所属行业',
    
    -- 客户阶段
    stage ENUM('POC', 'pilot', 'promotion', 'mature', 'renewal') DEFAULT 'POC'
        COMMENT '客户阶段：POC/试点/推广期/成熟期/续约期',
    
    -- 联系人信息
    contact_name VARCHAR(128) COMMENT '主要联系人',
    contact_phone VARCHAR(32) COMMENT '联系电话',
    contact_email VARCHAR(128) COMMENT '联系邮箱',
    
    -- 部署信息
    deploy_region VARCHAR(32) COMMENT '部署区域',
    platform_version VARCHAR(32) COMMENT '使用版本',
    product_lines JSON COMMENT '购买的产品线 ["数据中台", "BI工具"]',
    
    -- 渠道绑定信息
    feishu_user_id VARCHAR(128) COMMENT '飞书用户ID',
    wechat_user_id VARCHAR(128) COMMENT '微信用户ID',
    dingtalk_user_id VARCHAR(128) COMMENT '钉钉用户ID',
    
    -- SLA配置
    sla_level ENUM('standard', 'premium', 'enterprise') DEFAULT 'standard'
        COMMENT 'SLA等级：标准/高级/企业',
    
    -- 统计
    total_tickets INT DEFAULT 0 COMMENT '历史工单总数',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_stage (stage),
    INDEX idx_region (deploy_region),
    INDEX idx_feishu (feishu_user_id),
    INDEX idx_wechat (wechat_user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='客户表';

-- ============================================
-- 3. 工单表 (tickets) - 核心表
-- ============================================
CREATE TABLE tickets (
    id VARCHAR(32) PRIMARY KEY COMMENT '工单编号 TK-YYYYMMDD-NNN',
    title VARCHAR(255) NOT NULL COMMENT '工单标题',
    description TEXT COMMENT '问题描述',
    
    -- 客户关联
    customer_id VARCHAR(64) NOT NULL COMMENT '客户ID',
    customer_name VARCHAR(128) COMMENT '客户名称(冗余)',
    contact_info JSON COMMENT '联系方式 {phone, email}',
    
    -- 渠道信息
    channel ENUM('feishu', 'wechat', 'dingtalk', 'email', 'web', 'api') NOT NULL
        COMMENT '来源渠道',
    channel_user_id VARCHAR(128) COMMENT '渠道用户ID',
    session_id VARCHAR(128) COMMENT '会话/群ID（用于回复同步）',
    session_name VARCHAR(255) COMMENT '会话/群名称',
    
    -- 分类标签
    priority ENUM('P0', 'P1', 'P2', 'P3') DEFAULT 'P2'
        COMMENT '优先级：P0-紧急/P1-高/P2-中/P3-低',
    stage ENUM('POC', 'pilot', 'promotion', 'mature', 'renewal') 
        COMMENT '客户阶段',
    product_line VARCHAR(64) COMMENT '产品线',
    platform_version VARCHAR(32) COMMENT '平台版本',
    deploy_region VARCHAR(32) COMMENT '部署区域',
    category VARCHAR(64) COMMENT '问题分类：使用咨询/故障排查/需求反馈/投诉建议',
    tags JSON COMMENT '标签数组',
    
    -- 处理状态
    status ENUM('pending', 'assigned', 'processing', 'waiting_customer', 'resolved', 'closed', 'escalated') 
        DEFAULT 'pending'
        COMMENT '状态：待分配/已分配/处理中/待客户确认/已解决/已关闭/已升级',
    assignee_id VARCHAR(64) COMMENT '指派工程师ID',
    assignee_name VARCHAR(128) COMMENT '指派工程师姓名(冗余)',
    
    -- 升级信息
    escalated_to VARCHAR(64) COMMENT '升级给谁',
    escalate_reason TEXT COMMENT '升级原因',
    escalated_at TIMESTAMP NULL COMMENT '升级时间',
    
    -- SLA相关
    sla_deadline TIMESTAMP NULL COMMENT 'SLA截止时间',
    first_response_at TIMESTAMP NULL COMMENT '首次响应时间',
    first_response_duration INT COMMENT '首次响应耗时(分钟)',
    resolution_duration INT COMMENT '解决耗时(分钟)',
    
    -- 满意度评价
    rating TINYINT COMMENT '评分 1-5',
    rating_comment TEXT COMMENT '评价内容',
    rated_at TIMESTAMP NULL COMMENT '评价时间',
    
    -- 时间戳
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    assigned_at TIMESTAMP NULL COMMENT '分配时间',
    resolved_at TIMESTAMP NULL COMMENT '解决时间',
    closed_at TIMESTAMP NULL COMMENT '关闭时间',
    
    -- 索引优化
    INDEX idx_status (status),
    INDEX idx_assignee (assignee_id),
    INDEX idx_customer (customer_id),
    INDEX idx_created (created_at),
    INDEX idx_priority (priority, status),
    INDEX idx_product (product_line),
    INDEX idx_stage (stage),
    INDEX idx_channel_session (channel, session_id),
    INDEX idx_sla_deadline (sla_deadline),
    
    FOREIGN KEY (customer_id) REFERENCES customers(id),
    FOREIGN KEY (assignee_id) REFERENCES engineers(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单主表';

-- ============================================
-- 4. 消息记录表 (messages)
-- ============================================
CREATE TABLE messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(32) NOT NULL COMMENT '关联工单ID',
    
    -- 发送者信息
    sender_type ENUM('customer', 'engineer', 'system', 'bot') NOT NULL
        COMMENT '发送者类型',
    sender_id VARCHAR(64) NOT NULL COMMENT '发送者ID',
    sender_name VARCHAR(128) COMMENT '发送者姓名',
    sender_avatar VARCHAR(255) COMMENT '发送者头像',
    
    -- 消息内容
    content TEXT NOT NULL COMMENT '消息内容',
    content_type ENUM('text', 'image', 'file', 'rich_text', 'voice', 'video') 
        DEFAULT 'text' COMMENT '内容类型',
    content_raw TEXT COMMENT '原始内容（用于富文本）',
    
    -- 附件信息 (JSON数组)
    attachments JSON COMMENT '附件 [{name, url, size, type}]',
    
    -- 引用回复
    reply_to_message_id BIGINT COMMENT '回复的消息ID',
    reply_to_content TEXT COMMENT '被引用的内容摘要',
    
    -- 渠道同步
    source_channel ENUM('feishu', 'wechat', 'dingtalk', 'email', 'web', 'system') NOT NULL,
    synced_channels JSON COMMENT '已同步的渠道 ["feishu", "wechat"]',
    external_message_id VARCHAR(128) COMMENT '渠道端消息ID',
    
    -- 可见性
    visibility ENUM('public', 'internal') DEFAULT 'public'
        COMMENT '公开(客户可见)/内部(仅团队可见)',
    
    -- 快捷操作
    is_quick_reply BOOLEAN DEFAULT FALSE COMMENT '是否快捷回复',
    quick_reply_id VARCHAR(64) COMMENT '快捷回复模板ID',
    
    -- 时间戳
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_ticket (ticket_id),
    INDEX idx_sender (sender_type, sender_id),
    INDEX idx_created (created_at),
    INDEX idx_visibility (visibility),
    
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息记录表';

-- ============================================
-- 5. 内部备注表 (comments)
-- ============================================
CREATE TABLE comments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(32) NOT NULL COMMENT '关联工单ID',
    
    author_id VARCHAR(64) NOT NULL COMMENT '作者ID',
    author_name VARCHAR(128) COMMENT '作者姓名',
    author_role ENUM('engineer', 'admin', 'system') DEFAULT 'engineer',
    
    content TEXT NOT NULL COMMENT '备注内容',
    
    -- @提及
    mentions JSON COMMENT '提及的人员 [{id, name}]',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_ticket (ticket_id),
    INDEX idx_author (author_id),
    
    FOREIGN KEY (ticket_id) REFERENCES tickets(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='内部备注表';

-- ============================================
-- 6. 操作日志表 (operation_logs)
-- ============================================
CREATE TABLE operation_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    
    -- 操作对象
    entity_type ENUM('ticket', 'customer', 'engineer', 'system') NOT NULL,
    entity_id VARCHAR(64) NOT NULL COMMENT '对象ID',
    
    -- 操作信息
    action VARCHAR(64) NOT NULL COMMENT '操作类型：create/update/assign/reply/close等',
    operator_id VARCHAR(64) NOT NULL COMMENT '操作人ID',
    operator_name VARCHAR(128) COMMENT '操作人姓名',
    
    -- 变更详情
    old_values JSON COMMENT '变更前数据',
    new_values JSON COMMENT '变更后数据',
    description TEXT COMMENT '操作描述',
    
    -- IP和UA
    ip_address VARCHAR(64) COMMENT 'IP地址',
    user_agent TEXT COMMENT 'User-Agent',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_operator (operator_id),
    INDEX idx_action (action),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作日志表';

-- ============================================
-- 7. 快捷回复模板表 (quick_replies)
-- ============================================
CREATE TABLE quick_replies (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(128) NOT NULL COMMENT '模板标题',
    content TEXT NOT NULL COMMENT '模板内容',
    
    -- 分类
    category VARCHAR(64) COMMENT '分类：问候/常见问题/解决方案/结束语',
    tags JSON COMMENT '标签',
    
    -- 适用范围
    scope ENUM('personal', 'team', 'global') DEFAULT 'personal'
        COMMENT '范围：个人/团队/全局',
    owner_id VARCHAR(64) COMMENT '创建者ID',
    team_id VARCHAR(64) COMMENT '所属团队ID',
    
    -- 使用统计
    usage_count INT DEFAULT 0 COMMENT '使用次数',
    
    is_active BOOLEAN DEFAULT TRUE COMMENT '是否启用',
    sort_order INT DEFAULT 0 COMMENT '排序',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_scope (scope, owner_id),
    INDEX idx_category (category),
    INDEX idx_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='快捷回复模板表';

-- ============================================
-- 8. 知识库文章表 (knowledge_base)
-- ============================================
CREATE TABLE knowledge_base (
    id VARCHAR(64) PRIMARY KEY,
    title VARCHAR(255) NOT NULL COMMENT '文章标题',
    content TEXT NOT NULL COMMENT '文章内容',
    summary TEXT COMMENT '摘要',
    
    -- 分类
    category VARCHAR(64) COMMENT '分类',
    tags JSON COMMENT '标签',
    product_line VARCHAR(64) COMMENT '关联产品线',
    
    -- 作者
    author_id VARCHAR(64) COMMENT '作者ID',
    author_name VARCHAR(128) COMMENT '作者姓名',
    
    -- 状态
    status ENUM('draft', 'published', 'archived') DEFAULT 'draft'
        COMMENT '状态：草稿/已发布/已归档',
    
    -- 统计
    view_count INT DEFAULT 0 COMMENT '浏览次数',
    helpful_count INT DEFAULT 0 COMMENT '有帮助次数',
    
    published_at TIMESTAMP NULL COMMENT '发布时间',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    INDEX idx_status (status),
    INDEX idx_category (category),
    INDEX idx_product (product_line)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库表';

-- ============================================
-- 9. 通知记录表 (notifications)
-- ============================================
CREATE TABLE notifications (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    
    -- 接收者
    recipient_id VARCHAR(64) NOT NULL COMMENT '接收者ID',
    recipient_type ENUM('engineer', 'customer') DEFAULT 'engineer',
    
    -- 通知内容
    title VARCHAR(255) NOT NULL COMMENT '标题',
    content TEXT COMMENT '内容',
    
    -- 关联对象
    entity_type ENUM('ticket', 'message', 'system') NOT NULL,
    entity_id VARCHAR(64) COMMENT '对象ID',
    
    -- 渠道
    channel ENUM('app', 'email', 'sms', 'feishu', 'wechat') DEFAULT 'app'
        COMMENT '通知渠道',
    
    -- 状态
    is_read BOOLEAN DEFAULT FALSE COMMENT '是否已读',
    read_at TIMESTAMP NULL COMMENT '阅读时间',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_recipient (recipient_id, is_read),
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='通知记录表';

-- ============================================
-- 插入示例数据
-- ============================================

-- 示例工程师
INSERT INTO engineers (id, name, email, role, expertise, regions, status) VALUES
('eng_001', '张三', 'zhangsan@company.com', 'admin', '["数据中台", "AI平台"]', '["华北", "华东"]', 'active'),
('eng_002', '李四', 'lisi@company.com', 'senior', '["BI工具", "数据中台"]', '["华南"]', 'active'),
('eng_003', '王五', 'wangwu@company.com', 'engineer', '["AI平台"]', '["华北"]', 'active');

-- 示例客户
INSERT INTO customers (id, name, industry, stage, deploy_region, product_lines, feishu_user_id) VALUES
('cust_001', 'ABC科技有限公司', '互联网', 'mature', '华北', '["数据中台", "BI工具"]', 'ou_abc123'),
('cust_002', 'XYZ集团', '金融', 'promotion', '华东', '["AI平台"]', 'ou_xyz456');

-- 示例快捷回复
INSERT INTO quick_replies (id, title, content, category, scope) VALUES
('qr_001', '问候语', '您好，感谢您的咨询，我是技术支持工程师，很高兴为您服务。', '问候', 'global'),
('qr_002', '需要更多信息', '为了更好地帮助您解决问题，请提供以下信息：\n1. 错误截图\n2. 操作步骤\n3. 出现问题的时间', '常见问题', 'global'),
('qr_003', '问题已解决', '问题已解决，如有其他疑问欢迎随时联系。祝您使用愉快！', '结束语', 'global');

-- ============================================
-- 创建视图 (可选)
-- ============================================

-- 工单统计视图
CREATE VIEW ticket_stats AS
SELECT 
    DATE(created_at) as date,
    COUNT(*) as total,
    SUM(CASE WHEN priority = 'P0' THEN 1 ELSE 0 END) as p0_count,
    SUM(CASE WHEN priority = 'P1' THEN 1 ELSE 0 END) as p1_count,
    SUM(CASE WHEN status = 'resolved' THEN 1 ELSE 0 END) as resolved_count,
    AVG(resolution_duration) as avg_resolution_time
FROM tickets
GROUP BY DATE(created_at);

-- 工程师工作量视图
CREATE VIEW engineer_workload AS
SELECT 
    e.id,
    e.name,
    e.status,
    COUNT(t.id) as active_tickets,
    e.max_tickets,
    ROUND(COUNT(t.id) / e.max_tickets * 100, 2) as workload_percent
FROM engineers e
LEFT JOIN tickets t ON e.id = t.assignee_id AND t.status IN ('assigned', 'processing', 'waiting_customer')
GROUP BY e.id;

-- ============================================
-- 完成
-- ============================================
SELECT 'Database initialized successfully!' as message;
