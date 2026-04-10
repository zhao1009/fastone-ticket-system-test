# 飞书客户数据源配置指南

## 概述

本系统支持从飞书文档（多维表格或电子表格）读取客户信息，替代本地数据库中的客户表。

## 优势

1. **统一管理**: 客户信息在飞书文档中维护，多人协作编辑
2. **自动同步**: 系统定期从飞书同步客户数据
3. **自动填充**: 新建工单时选择客户，自动填充客户阶段、产品线、平台版本、部署区域等信息
4. **无需数据库维护**: 客户信息变更无需修改数据库

## 配置步骤

### 方式一：使用飞书多维表格（推荐）

#### 1. 创建多维表格

在飞书中创建一个新的多维表格，包含以下字段：

| 字段名 | 类型 | 说明 | 必填 |
|--------|------|------|------|
| 客户ID | 文本 | 客户唯一标识 | 是 |
| 客户名称 | 文本 | 客户公司名 | 是 |
| 行业 | 文本 | 所属行业 | 否 |
| 客户阶段 | 单选 | POC/pilot/promotion/mature/renewal | 否 |
| 联系人 | 文本 | 主要联系人姓名 | 否 |
| 联系电话 | 文本 | 联系人电话 | 否 |
| 联系邮箱 | 文本 | 联系人邮箱 | 否 |
| 部署区域 | 文本 | 华北/华东/华南/西南等 | 否 |
| 平台版本 | 文本 | 使用的产品版本 | 否 |
| 产品线 | 多选 | 购买的产品线列表 | 否 |
| 飞书用户ID | 文本 | 飞书用户ID | 否 |
| SLA等级 | 单选 | standard/premium/enterprise | 否 |
| 状态 | 单选 | active/inactive | 否 |
| 备注 | 文本 | 其他信息 | 否 |

#### 2. 获取多维表格Token

1. 打开飞书多维表格
2. 复制浏览器地址栏中的URL，格式如：
   ```
   https://xxx.feishu.cn/base/AbCdEfGh?table=IjKlMnOp
   ```
3. 提取参数：
   - `AbCdEfGh` 就是 `FEISHU_CUSTOMER_BITABLE_TOKEN`
   - `IjKlMnOp` 就是 `FEISHU_CUSTOMER_TABLE_ID`

#### 3. 配置环境变量

在 `.env` 文件中添加：

```bash
FEISHU_CUSTOMER_DATA_SOURCE=bitable
FEISHU_CUSTOMER_BITABLE_TOKEN=AbCdEfGh
FEISHU_CUSTOMER_TABLE_ID=IjKlMnOp
```

### 方式二：使用飞书电子表格

#### 1. 创建电子表格

在飞书中创建一个新的电子表格，第一行为表头，包含以下列：

| 客户ID | 客户名称 | 行业 | 客户阶段 | 联系人 | 联系电话 | 联系邮箱 | 部署区域 | 平台版本 | 产品线 | 飞书用户ID | SLA等级 | 状态 | 备注 |
|--------|----------|------|----------|--------|----------|----------|----------|----------|--------|------------|---------|------|------|
| C001 | ABC科技 | 互联网 | mature | 张三 | 13800138000 | zhangsan@abc.com | 华北 | v2.5.0 | 数据中台,BI工具 | ou_xxx | standard | active | |

#### 2. 获取电子表格Token

1. 打开飞书电子表格
2. 复制浏览器地址栏中的URL，格式如：
   ```
   https://xxx.feishu.cn/sheets/AbCdEfGh
   ```
3. 提取 `AbCdEfGh` 作为 `FEISHU_CUSTOMER_SHEET_TOKEN`

#### 3. 配置环境变量

在 `.env` 文件中添加：

```bash
FEISHU_CUSTOMER_DATA_SOURCE=sheet
FEISHU_CUSTOMER_SHEET_TOKEN=AbCdEfGh
FEISHU_CUSTOMER_SHEET_ID=0  # 通常是0，表示第一个工作表
```

## 字段映射说明

系统支持多种字段命名方式，以下字段名都可以被识别：

- **客户ID**: `客户ID`, `客户编号`, `ID`, `id`, `CustID`, `客户代码`
- **客户名称**: `客户名称`, `客户`, `Name`, `name`, `客户公司`, `公司名称`
- **行业**: `行业`, `Industry`, `所属行业`
- **客户阶段**: `客户阶段`, `Stage`, `阶段`
- **联系人**: `联系人`, `Contact`, `主要联系人`
- **联系电话**: `联系电话`, `Phone`, `电话`, `手机`
- **联系邮箱**: `联系邮箱`, `Email`, `邮箱`
- **部署区域**: `部署区域`, `Region`, `区域`, `部署地区`
- **平台版本**: `平台版本`, `Version`, `版本`, `使用版本`
- **产品线**: `产品线`, `ProductLines`, `购买产品`, `产品`
- **飞书用户ID**: `飞书用户ID`, `FeishuID`, `飞书ID`
- **SLA等级**: `SLA等级`, `SLA`, `服务等级`
- **状态**: `状态`, `Status`, `客户状态`

## 客户阶段值

系统支持以下客户阶段（自动标准化）：

| 输入值 | 系统值 | 说明 |
|--------|--------|------|
| POC, poc, 试用, 测试 | POC | 试用阶段 |
| pilot, Pilot, 试点 | pilot | 试点阶段 |
| promotion, 推广, 推广期 | promotion | 推广期 |
| mature, 成熟, 成熟期 | mature | 成熟期 |
| renewal, 续约, 续约期 | renewal | 续约期 |

## API接口

### 获取客户列表

```http
GET /api/tickets/customers
```

返回客户列表，包含自动填充所需的信息：

```json
[
  {
    "value": "C001",
    "label": "ABC科技",
    "stage": "mature",
    "productLines": ["数据中台", "BI工具"],
    "platformVersion": "v2.5.0",
    "deployRegion": "华北"
  }
]
```

### 手动同步客户数据

```http
POST /api/customers/sync
```

强制从飞书文档重新同步客户数据。

### 获取缓存状态

```http
GET /api/customers/status/cache
```

返回客户数据缓存状态：

```json
{
  "size": 50,
  "lastSync": "2024-01-15T10:30:00.000Z",
  "isExpired": false,
  "ttl": 300000
}
```

## 自动同步配置

可以通过环境变量配置自动同步：

```bash
# 自动同步间隔（毫秒），例如10分钟
CUSTOMER_SYNC_INTERVAL=600000

# 缓存有效期（毫秒），默认5分钟
CUSTOMER_CACHE_TTL=300000
```

设为 `0` 则关闭自动同步，需要手动调用 `/api/customers/sync` 接口。

## 故障排查

### 客户列表为空

1. 检查 `.env` 文件中的飞书配置是否正确
2. 检查飞书应用是否有访问多维表格/电子表格的权限
3. 查看后端日志中的错误信息
4. 尝试手动调用同步接口：`POST /api/customers/sync`

### 自动填充不工作

1. 确认客户数据中包含 `stage`, `productLines`, `platformVersion`, `deployRegion` 字段
2. 检查字段名是否符合支持的命名方式
3. 查看浏览器控制台是否有JavaScript错误

### 同步失败

1. 检查飞书应用凭证是否过期
2. 确认多维表格/电子表格的URL是否正确
3. 检查网络连接是否正常
4. 查看后端日志获取详细错误信息

## 回滚方案

如果需要恢复使用本地数据库客户表：

1. 修改 `.env` 文件，注释掉飞书客户相关配置：
   ```bash
   # FEISHU_CUSTOMER_DATA_SOURCE=bitable
   # FEISHU_CUSTOMER_BITABLE_TOKEN=xxx
   ```

2. 重启后端服务

3. 系统会自动回退到使用本地SQLite数据库中的customers表

或者使用备份恢复：

```bash
# 恢复备份
cp -r /home/ubuntu/.openclaw/workspace/ticket-system-backup-20260402-145233/* /home/ubuntu/.openclaw/workspace/ticket-system/
```
