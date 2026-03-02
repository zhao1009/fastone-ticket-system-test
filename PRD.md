# 客户案例工单系统 - 产品功能说明书 (PRD)

**版本**: v1.0  
**日期**: 2026-03-02  
**作者**: Product Manager  
**状态**: 待开发

---

## 1. 产品概述

### 1.1 产品定位
一套全渠道客户案例工单管理系统，支持从微信、飞书等 IM 工具自动收集客户问题，形成标准化工单，分配给工程师处理，并将处理结果同步回原始沟通渠道。

### 1.2 核心价值
- **统一入口**: 聚合多平台客户咨询，避免信息分散
- **高效流转**: 自动化工单创建、分配、追踪
- **闭环服务**: 工程师回复自动同步到客户原聊天窗口
- **数据沉淀**: 案例库积累，支持知识复用

### 1.3 目标用户
| 角色 | 描述 | 核心需求 |
|------|------|----------|
| 客户 | 使用产品的终端用户 | 快速获得技术支持 |
| 工程师 | 处理技术问题的实施人员 | 清晰了解问题上下文，高效解决 |
| Admin | 工单分配管理人员 | 合理分配 workload，监控处理进度 |
| 管理员 | 系统配置和数据分析人员 | 查看统计报表，优化服务流程 |

---

## 2. 功能架构

```
┌─────────────────────────────────────────────────────────────┐
│                      接入层 (Channel Layer)                   │
│  ┌─────────┐  ┌─────────┐  ┌─────────┐  ┌─────────────────┐ │
│  │  微信   │  │  飞书   │  │  钉钉   │  │  Web/App/邮件   │ │
│  └────┬────┘  └────┬────┘  └────┬────┘  └────────┬────────┘ │
│       └─────────────┴─────────────┴────────────────┘          │
└───────────────────────────┬─────────────────────────────────┘
                            │ Webhook / API
┌───────────────────────────▼─────────────────────────────────┐
│                    业务逻辑层 (Service Layer)                 │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │  消息处理器   │  │  工单引擎     │  │  通知分发器       │   │
│  │  - 消息解析   │  │  - 创建/更新  │  │  - 渠道适配       │   │
│  │  - 智能分类   │  │  - 分配策略   │  │  - 消息推送       │   │
│  └──────────────┘  └──────────────┘  └──────────────────┘   │
└───────────────────────────┬─────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────┐
│                     数据层 (Data Layer)                       │
│  ┌──────────────┐  ┌──────────────┐  ┌──────────────────┐   │
│  │   工单数据    │  │   客户数据    │  │    知识库         │   │
│  │   消息记录    │  │   工程师数据  │  │    操作日志       │   │
│  └──────────────┘  └──────────────┘  └──────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

---

## 3. 核心功能模块

### 3.1 多渠道接入模块

#### 3.1.1 支持的渠道
| 渠道 | 接入方式 | 消息类型 | 优先级 |
|------|----------|----------|--------|
| 飞书 | Webhook + Bot | 单聊、群聊 | P0 |
| 微信 | 企业微信 API | 单聊、群聊 | P0 |
| 钉钉 | Webhook + Bot | 单聊、群聊 | P1 |
| 邮件 | IMAP/SMTP | 邮件 | P2 |
| Web表单 | REST API | 表单提交 | P1 |

#### 3.1.2 消息处理流程
```
客户发送消息 → 渠道Webhook → 消息解析器 → 提取关键信息 → 创建/关联工单
                                              ↓
                                    [客户ID, 内容, 时间, 渠道, 会话ID]
```

#### 3.1.3 消息解析规则
- **自动识别**: 新客户咨询 → 创建新工单
- **关联识别**: 同一客户 30 分钟内的新消息 → 追加到现有工单
- **关键词触发**: "紧急"、"故障"、"宕机" → 自动提升优先级

---

### 3.2 工单管理模块

#### 3.2.1 工单数据结构

```typescript
interface Ticket {
  // 基础信息
  id: string;                    // 工单编号，如 TK-20260302-001
  title: string;                 // 工单标题（自动生成或人工填写）
  description: string;           // 问题描述
  
  // 客户信息
  customer: {
    id: string;                  // 客户唯一标识
    name: string;                // 客户名称
    contact: string;             // 联系人
    channel: 'feishu' | 'wechat' | 'dingtalk' | 'email' | 'web';
    channelId: string;           // 渠道用户ID
    sessionId: string;           // 会话/群ID（用于回复同步）
  };
  
  // 分类标签
  priority: 'P0-紧急' | 'P1-高' | 'P2-中' | 'P3-低';
  stage: 'POC' | '试点' | '推广期' | '成熟期' | '续约期';
  productLine: string;           // 产品线，如：数据中台、AI平台、BI工具
  platformVersion: string;       // 平台版本号
  deployRegion: string;          // 部署区域，如：华北、华东、华南、海外
  category: string;              // 问题分类：使用咨询/故障排查/需求反馈/投诉建议
  
  // 处理状态
  status: 'pending' | 'assigned' | 'processing' | 'waiting_customer' | 'resolved' | 'closed';
  assignee: string | null;       // 指派工程师ID
  
  // 时间戳
  createdAt: DateTime;
  updatedAt: DateTime;
  assignedAt: DateTime | null;
  resolvedAt: DateTime | null;
  
  // 关联数据
  messages: Message[];           // 消息记录
  attachments: Attachment[];     // 附件
  comments: Comment[];           // 内部备注
}
```

#### 3.2.2 工单生命周期
```
[创建] → [待分配] → [已分配] → [处理中] → [待客户确认] → [已解决] → [已关闭]
            ↓           ↓           ↓              ↓
         [转派]     [升级]      [挂起]         [重新打开]
```

#### 3.2.3 状态说明
| 状态 | 说明 | 可操作 |
|------|------|--------|
| pending | 刚创建，待 Admin 分配 | 分配、编辑、关闭 |
| assigned | 已分配给工程师 | 开始处理、转派、升级 |
| processing | 工程师正在处理 | 添加回复、挂起、标记待确认 |
| waiting_customer | 等待客户反馈 | 提醒客户、超时自动升级 |
| resolved | 问题已解决 | 客户确认关闭、 reopen |
| closed | 工单结束 | 仅查看、重新打开 |

---

### 3.3 工单分配模块

#### 3.3.1 分配方式
1. **手动分配**: Admin 在后台选择工程师
2. **自动分配**: 基于规则引擎自动分配
3. **主动认领**: 工程师从工单池领取

#### 3.3.2 自动分配规则
```yaml
rules:
  - name: 产品线匹配
    condition: ticket.productLine == engineer.expertise
    weight: 40
    
  - name: 负载均衡
    condition: engineer.openTickets < 10
    weight: 30
    
  - name: 历史关系
    condition: engineer.servedCustomers.contains(ticket.customer.id)
    weight: 20
    
  - name: 响应时间
    condition: engineer.avgResponseTime < 2h
    weight: 10
```

#### 3.3.3 升级机制
- **自动升级**: P0 工单 15 分钟未响应 → 升级至主管
- **手动升级**: 工程师无法解决 → 升级至高级工程师/研发团队

---

### 3.4 工程师工作台

#### 3.4.1 功能清单
- [ ] 我的工单列表（按状态筛选）
- [ ] 工单详情查看
- [ ] 回复客户（支持富文本、图片、附件）
- [ ] 内部备注（仅团队可见）
- [ ] 状态变更
- [ ] 转派/升级
- [ ] 快捷回复模板
- [ ] 关联知识库文章

#### 3.4.2 回复同步机制
```
工程师在系统回复 → 消息分发器 → 渠道适配器 → 发送到客户原聊天窗口
                                    ↓
                              [飞书Bot/微信Bot/钉钉Bot]
```

**同步规则：**
- 公开回复 → 同步到客户渠道
- 内部备注 → 仅团队可见，不同步
- @提及 → 可指定只通知相关人员

---

### 3.5 Admin 管理后台

#### 3.5.1 工单管理
- [ ] 全部工单列表（高级筛选）
- [ ] 批量分配/转派
- [ ] 工单编辑（修改字段）
- [ ] 强制关闭/删除

#### 3.5.2 工程师管理
- [ ] 工程师增删改查
- [ ] 技能标签设置
- [ ] 工作量监控
- [ ] 绩效统计

#### 3.5.3 系统配置
- [ ] 分配规则配置
- [ ] SLA 设置（响应时间、解决时间）
- [ ] 自动回复模板
- [ ] 通知渠道配置

---

### 3.6 数据统计模块

#### 3.6.1 核心指标
| 指标 | 说明 | 计算方式 |
|------|------|----------|
| 工单总量 | 统计周期内创建的工单数 | count(tickets) |
| 平均响应时间 | 创建到首次回复的时间 | avg(first_response - created_at) |
| 平均解决时间 | 创建到解决的时间 | avg(resolved_at - created_at) |
| 满意度评分 | 客户评价平均分 | avg(rating) |
| 一次解决率 | 无需 reopen 的工单占比 | resolved_once / total_resolved |
| 工程师负载 | 人均处理工单数 | tickets / engineers |

#### 3.6.2 可视化报表
- 工单趋势图（日/周/月）
- 优先级分布饼图
- 产品线问题分布
- 工程师工作量排行
- 客户满意度趋势

---

## 4. 数据库设计

### 4.1 ER 图
```
┌─────────────┐       ┌─────────────┐       ┌─────────────┐
│  customers  │◄──────┤   tickets   │◄──────┤   messages  │
└─────────────┘       └──────┬──────┘       └─────────────┘
                             │
       ┌─────────────────────┼─────────────────────┐
       ▼                     ▼                     ▼
┌─────────────┐       ┌─────────────┐       ┌─────────────┐
│  engineers  │◄──────┤  comments   │       │ attachments │
└─────────────┘       └─────────────┘       └─────────────┘
```

### 4.2 表结构

#### tickets 表
```sql
CREATE TABLE tickets (
    id VARCHAR(32) PRIMARY KEY COMMENT '工单编号 TK-YYYYMMDD-NNN',
    title VARCHAR(255) NOT NULL COMMENT '工单标题',
    description TEXT COMMENT '问题描述',
    
    -- 客户信息
    customer_id VARCHAR(64) NOT NULL COMMENT '客户ID',
    customer_name VARCHAR(128) COMMENT '客户名称',
    contact_info JSON COMMENT '联系方式 {phone, email}',
    channel ENUM('feishu','wechat','dingtalk','email','web') NOT NULL,
    channel_user_id VARCHAR(128) COMMENT '渠道用户ID',
    session_id VARCHAR(128) COMMENT '会话/群ID',
    
    -- 分类字段
    priority ENUM('P0','P1','P2','P3') DEFAULT 'P2' COMMENT '优先级',
    stage ENUM('POC','pilot','promotion','mature','renewal') COMMENT '客户阶段',
    product_line VARCHAR(64) COMMENT '产品线',
    platform_version VARCHAR(32) COMMENT '平台版本',
    deploy_region VARCHAR(32) COMMENT '部署区域',
    category VARCHAR(64) COMMENT '问题分类',
    tags JSON COMMENT '标签数组',
    
    -- 处理状态
    status ENUM('pending','assigned','processing','waiting_customer','resolved','closed') DEFAULT 'pending',
    assignee_id VARCHAR(64) COMMENT '指派工程师ID',
    
    -- 时间戳
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    assigned_at TIMESTAMP NULL,
    resolved_at TIMESTAMP NULL,
    closed_at TIMESTAMP NULL,
    
    -- SLA
    sla_deadline TIMESTAMP NULL COMMENT 'SLA截止时间',
    first_response_at TIMESTAMP NULL COMMENT '首次响应时间',
    
    INDEX idx_status (status),
    INDEX idx_assignee (assignee_id),
    INDEX idx_customer (customer_id),
    INDEX idx_created (created_at),
    INDEX idx_priority (priority, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单主表';
```

#### messages 表
```sql
CREATE TABLE messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    ticket_id VARCHAR(32) NOT NULL COMMENT '关联工单ID',
    
    -- 发送者信息
    sender_type ENUM('customer','engineer','system','bot') NOT NULL,
    sender_id VARCHAR(64) NOT NULL,
    sender_name VARCHAR(128),
    
    -- 消息内容
    content TEXT NOT NULL COMMENT '消息内容',
    content_type ENUM('text','image','file','rich_text') DEFAULT 'text',
    attachments JSON COMMENT '附件信息 [{name, url, size}]',
    
    -- 渠道同步
    source_channel ENUM('feishu','wechat','dingtalk','email','web','system') NOT NULL,
    synced_channels JSON COMMENT '已同步的渠道 ["feishu", "wechat"]',
    
    -- 可见性
    visibility ENUM('public','internal') DEFAULT 'public' COMMENT '公开/内部',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    INDEX idx_ticket (ticket_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息记录表';
```

#### engineers 表
```sql
CREATE TABLE engineers (
    id VARCHAR(64) PRIMARY KEY,
    name VARCHAR(128) NOT NULL,
    email VARCHAR(128) UNIQUE,
    phone VARCHAR(32),
    
    -- 工作状态
    status ENUM('active','busy','offline','vacation') DEFAULT 'active',
    max_tickets INT DEFAULT 10 COMMENT '最大并发工单数',
    
    -- 技能标签
    expertise JSON COMMENT '专长产品线 ["数据中台", "AI平台"]',
    regions JSON COMMENT '负责区域 ["华北", "华东"]',
    
    -- 权限
    role ENUM('engineer','senior','admin','super_admin') DEFAULT 'engineer',
    
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工程师表';
```

---

## 5. API 接口设计

### 5.1 核心接口清单

| 方法 | 路径 | 说明 | 权限 |
|------|------|------|------|
| POST | /api/webhook/:channel | 接收渠道消息 | Public |
| GET | /api/tickets | 工单列表查询 | Engineer+ |
| GET | /api/tickets/:id | 工单详情 | Engineer+ |
| POST | /api/tickets | 创建工单 | System |
| PUT | /api/tickets/:id/assign | 分配工单 | Admin+ |
| POST | /api/tickets/:id/reply | 回复工单 | Engineer+ |
| PUT | /api/tickets/:id/status | 变更状态 | Engineer+ |
| GET | /api/engineers | 工程师列表 | Admin+ |
| GET | /api/dashboard/stats | 统计数据 | Admin+ |

### 5.2 Webhook 接收示例

**飞书 Webhook:**
```http
POST /api/webhook/feishu
Content-Type: application/json

{
  "schema": "2.0",
  "header": {
    "event_id": "xxx",
    "token": "verify_token",
    "create_time": "1234567890"
  },
  "event": {
    "message": {
      "message_id": "om_xxx",
      "chat_type": "group",
      "chat_id": "oc_xxx",
      "sender": {
        "sender_id": {"union_id": "ou_xxx"},
        "sender_type": "user"
      },
      "content": "{\"text\": \"系统登录不上了，急！\"}"
    }
  }
}
```

**响应:**
```json
{
  "code": 0,
  "data": {
    "ticket_id": "TK-20260302-001",
    "action": "created",
    "message": "工单已创建，编号 TK-20260302-001"
  }
}
```

### 5.3 回复同步接口

```http
POST /api/tickets/TK-20260302-001/reply
Authorization: Bearer <token>
Content-Type: application/json

{
  "content": "您好，问题已收到，正在排查...",
  "content_type": "text",
  "sync_to_channel": true,
  "visibility": "public"
}
```

---

## 6. 前端页面设计

### 6.1 页面清单

| 页面 | 路径 | 角色 | 核心功能 |
|------|------|------|----------|
| 登录页 | /login | All | 账号密码/SSO登录 |
| 工单列表 | /tickets | Engineer+ | 筛选、排序、批量操作 |
| 工单详情 | /tickets/:id | Engineer+ | 查看、回复、状态变更 |
| 工程师工作台 | /workspace | Engineer | 我的工单、快捷操作 |
| Admin面板 | /admin | Admin+ | 分配、配置、监控 |
| 数据报表 | /dashboard | Admin+ | 统计图表、导出 |
| 客户管理 | /customers | Admin+ | 客户信息、历史工单 |
| 知识库 | /knowledge | All | 常见问题、解决方案 |

### 6.2 工单列表页原型

```
┌─────────────────────────────────────────────────────────────────┐
│  🔍 搜索工单...    [筛选 ▼] [产品线 ▼] [优先级 ▼] [状态 ▼]      │
├─────────────────────────────────────────────────────────────────┤
│  ☐  工单编号      客户/标题          优先级  状态    负责人   更新时间 │
│  ─────────────────────────────────────────────────────────────  │
│  ☐  TK-20260302-001  张三科技-登录失败    P1    处理中   李四    10分钟前 │
│  ☐  TK-20260302-002  李四集团-数据同步    P0    待分配   --      5分钟前  │
│  ☐  TK-20260302-003  王五公司-报表导出    P2    已解决   赵六    1小时前  │
├─────────────────────────────────────────────────────────────────┤
│  [批量分配] [批量关闭]                        ◀ 1 2 3 ... 10 ▶  │
└─────────────────────────────────────────────────────────────────┘
```

### 6.3 工单详情页原型

```
┌─────────────────────────────────────────────────────────────────┐
│  TK-20260302-001  张三科技-登录失败                    [编辑] [关闭] │
│  P1 · POC · 数据中台 · v2.5.1 · 华北                          │
├──────────────────┬──────────────────────────────────────────────┤
│  📋 客户信息      │  💬 对话记录                                  │
│  ───────────────  │  ─────────────────────────────────────────   │
│  客户: 张三科技    │  🧑 客户 10:00                               │
│  联系人: 张经理    │  系统登录不上了，急！                          │
│  渠道: 飞书(群)   │                                              │
│  电话: 138****    │  👨‍💻 李四 10:05                              │
│                  │  您好，问题已收到，请提供一下错误截图...         │
│  ───────────────  │                                              │
│  👤 处理信息      │  🧑 客户 10:08                               │
│  ───────────────  │  [图片]                                       │
│  负责人: 李四      │                                              │
│  状态: 处理中     │  👨‍💻 李四 10:15 (内部备注)                    │
│  创建: 10:00      │  看起来是证书过期问题，已联系运维...            │
│  SLA: 剩余 3小时  │                                              │
│                  │  ┌─────────────────────────────────────┐    │
│  [转派] [升级]    │  │ 📝 输入回复...          [📎] [发送] │    │
│                  │  └─────────────────────────────────────┘    │
└──────────────────┴──────────────────────────────────────────────┘
```

---

## 7. 技术选型建议

### 7.1 后端技术栈
| 层级 | 推荐方案 | 备选方案 |
|------|----------|----------|
| 语言 | Node.js / Python | Go / Java |
| 框架 | Express / Fastify | NestJS / Django |
| 数据库 | MySQL 8.0 | PostgreSQL |
| 缓存 | Redis | Memcached |
| 消息队列 | RabbitMQ | Apache Kafka |
| 搜索引擎 | Elasticsearch | Meilisearch |

### 7.2 前端技术栈
| 类型 | 推荐方案 |
|------|----------|
| 框架 | React 18 + TypeScript |
| UI库 | Ant Design / Arco Design |
| 状态管理 | Zustand / Redux Toolkit |
| 路由 | React Router v6 |
| 构建 | Vite |

### 7.3 部署架构
```
┌─────────────────────────────────────────┐
│              Nginx (反向代理)            │
└──────────────────┬──────────────────────┘
                   │
    ┌──────────────┼──────────────┐
    ▼              ▼              ▼
┌─────────┐  ┌─────────┐  ┌─────────┐
│ Frontend │  │ Backend │  │ WebSocket│
│  (静态)  │  │  (API)  │  │ (实时)   │
└─────────┘  └────┬────┘  └─────────┘
                  │
        ┌─────────┼─────────┐
        ▼         ▼         ▼
    ┌───────┐ ┌───────┐ ┌───────┐
    │ MySQL │ │ Redis │ │RabbitMQ│
    └───────┘ └───────┘ └───────┘
```

---

## 8. 开发里程碑

### Phase 1: MVP (2周)
- [ ] 基础数据库设计
- [ ] 飞书 Webhook 接入
- [ ] 工单创建与展示
- [ ] 简单分配功能

### Phase 2: 核心功能 (2周)
- [ ] 多渠道接入（微信、钉钉）
- [ ] 工程师工作台
- [ ] 回复同步机制
- [ ] 状态流转

### Phase 3: 完善 (2周)
- [ ] Admin 后台
- [ ] 数据统计报表
- [ ] 知识库集成
- [ ] SLA 监控

### Phase 4: 优化 (1周)
- [ ] 性能优化
- [ ] 自动化测试
- [ ] 文档完善
- [ ] 上线部署

---

## 9. 附录

### 9.1 术语表
| 术语 | 说明 |
|------|------|
| SLA | Service Level Agreement，服务等级协议 |
| Webhook | HTTP 回调，用于实时接收消息 |
| 工单池 | 待分配的工单集合 |
| Reopen | 已解决工单被重新打开 |

### 9.2 参考文档
- [飞书开放平台](https://open.feishu.cn/)
- [企业微信开发者中心](https://developer.work.weixin.qq.com/)
- [钉钉开放平台](https://open.dingtalk.com/)

---

**文档结束**

如需进一步细化某个模块的设计，请告知！
