# 外部案例创建 API

## Endpoint

`POST /api/external/cases`

支持两种请求格式：

- `multipart/form-data`：推荐，用于同时提交截图文件。
- `application/json`：用于只提交文本信息，或提交已经上传好的 `/uploads/...` 截图 URL。

如果服务端设置了 `EXTERNAL_CASE_API_TOKEN`，调用方必须提供以下任一鉴权方式：

- Header `Authorization: Bearer <token>`
- Header `x-api-key: <token>`

## 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `product` / `productLine` | 是 | 产品或产品线，会写入工单产品线 |
| `customerType` | 否 | `personal` 或 `enterprise`，默认 `enterprise` |
| `customerName` | 否 | 个人用户名或客户名称 |
| `companyName` | 否 | 企业名称 |
| `customerEmail` / `email` | 是 | 客户邮箱 |
| `contactName` | 否 | 联系人 |
| `contactPhone` | 否 | 联系电话 |
| `externalUserId` | 否 | 外部系统用户 ID |
| `description` / `problemDescription` | 是 | 问题描述 |
| `category` / `questionCategory` / `eventType` | 否 | 问题分类 |
| `title` | 否 | 工单标题；不传会自动生成 |
| `priority` | 否 | `P0`/`P1`/`P2`/`P3`，默认 `P2` |
| `platformVersion` | 否 | 产品版本 |
| `deployRegion` | 否 | 部署区域 |
| `customerId` | 否 | 如果传已有客户 ID，会关联客户并自动带入阶段、版本、区域等信息 |
| `screenshots` | 否 | `multipart/form-data` 多文件字段，最多 10 张，每张 5MB |
| `screenshotUrls` | 否 | JSON 或逗号分隔的 `/uploads/...` 图片 URL |

企业或个人的详细客户信息会写入工单描述，不会自动创建客户主数据，避免污染客户列表。

## multipart 示例

```bash
curl -X POST http://localhost:3002/api/external/cases \
  -H "x-api-key: <token>" \
  -F product=FCP-Suite \
  -F customerType=enterprise \
  -F companyName=示例企业 \
  -F customerEmail=user@example.com \
  -F contactName=张三 \
  -F category=登录问题 \
  -F description=无法登录控制台 \
  -F screenshots=@/path/to/screenshot.png
```

## JSON 示例

```json
{
  "product": "FCP-Suite",
  "customerType": "personal",
  "customerName": "张三",
  "customerEmail": "zhangsan@example.com",
  "category": "登录问题",
  "description": "无法登录控制台",
  "screenshotUrls": ["/uploads/example.png"]
}
```

## 返回

```json
{
  "success": true,
  "ticketId": "TK-20260610120730-AFWP",
  "ticket": {},
  "attachments": {
    "urls": ["/uploads/example.png"],
    "indexed": 1
  }
}
```
