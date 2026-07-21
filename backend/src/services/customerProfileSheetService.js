const dotenv = require('dotenv');
const path = require('path');
const axios = require('axios');

dotenv.config({ path: path.join(__dirname, '../../.env') });

const PROFILE_SHEET_TOKEN = process.env.FEISHU_CUSTOMER_PROFILE_SHEET_TOKEN || 'JN1WsjctuhsY7JtWROhcIEqknKc';
const PROFILE_SHEET_ID = process.env.FEISHU_CUSTOMER_PROFILE_SHEET_ID || '670ceb';
const MAX_COLUMNS = process.env.FEISHU_CUSTOMER_PROFILE_MAX_COLUMNS || 'AZ';
const MAX_ROWS = process.env.FEISHU_CUSTOMER_PROFILE_MAX_ROWS || '5000';

const FIELD_ALIASES = {
  customerId: ['客户ID', '客户 ID', '客户编号', 'ID', 'id', 'customerId', 'customer_id'],
  deployId: ['部署ID', '部署 ID', '部署编号', 'deployId', 'deploy_id'],
  customerName: ['客户名称', '客户', '客户名', '公司名称', '企业名称', 'customerName', 'name'],
  productLines: ['产品线', '产品', '购买产品', 'productLines', 'product_line'],
  currentVersion: ['当前版本', '平台版本', '当前部署版本', '版本', 'currentVersion'],
  deployRegion: ['部署区域', '区域', 'deployRegion'],
  envStatus: ['环境状态', '环境状态字段', 'envStatus', 'env_status'],
  stage: ['客户阶段', '阶段', 'stage'],
  serviceLevel: ['服务等级', 'serviceLevel'],
  serviceExpireDate: ['服务到期时间', '服务到期', 'serviceExpireDate'],
  sales: ['销售', 'sales'],
  sc: ['SC', 'sc'],
  support: ['Support', 'support'],
  summary: ['客户简介', '简介', 'Profile', 'profile', 'summary'],
  businessBackground: ['业务背景', '背景', 'businessBackground'],
  usageScenario: ['使用场景', '应用场景', '场景', 'usageScenario'],
  keyContacts: ['关键联系人', '联系人', '客户联系人', 'keyContacts'],
  successCriteria: ['成功标准', '验收标准', 'successCriteria'],
  risks: ['风险关注', '风险', '关注事项', 'risks'],
  nextSteps: ['下一步计划', '下一步', '后续计划', 'nextSteps'],
  monitoringRetentionDays: ['监控数据保留时间(天)', '监控数据保留时间', 'monitoringRetentionDays'],
  taskDataRetention: ['任务数据保留时间', 'taskDataRetention'],
  alertConfigured: ['是否有配置告警', '配置告警', 'alertConfigured'],
  backupConfigured: ['是否配置备份', '配置备份', 'backupConfigured'],
  clusterHaStatus: ['集群HA状态', '集群 HA 状态', 'HA状态', 'clusterHaStatus'],
  ntpSyncCheck: ['NTP同步检查', 'NTP 同步检查', 'ntpSyncCheck'],
  idleNodes: ['是否有闲置节点', '闲置节点', 'idleNodes'],
  fschedVersion: ['fsched版本', 'fschedVersion'],
  authSystem: ['认证系统', 'authSystem'],
  accountInfo: ['账号信息', '账户信息', 'accountInfo'],
  customConfig: ['定制配置', 'customConfig'],
  notes: ['备注', '说明', 'notes'],
  updatedAt: ['更新时间', '更新日期', '最后更新时间', 'updatedAt']
};

function normalizeHeader(value) {
  return String(value || '').trim().toLowerCase().replace(/\s+/g, '');
}

function dateValue(value) {
  if (!value) return '';
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString().slice(0, 10);
}

function cellToText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }

  if (Array.isArray(value)) {
    return value.map(cellToText).join('');
  }

  if (typeof value === 'object') {
    if (value.text !== undefined && value.text !== null) return String(value.text);
    if (value.link !== undefined && value.link !== null) return String(value.link);
    if (value.name !== undefined && value.name !== null) return String(value.name);
    if (value.value !== undefined && value.value !== null) return cellToText(value.value);
    return '';
  }

  return String(value);
}

function columnName(index) {
  let name = '';
  let n = index + 1;
  while (n > 0) {
    const mod = (n - 1) % 26;
    name = String.fromCharCode(65 + mod) + name;
    n = Math.floor((n - mod) / 26);
  }
  return name;
}

function effectiveDeployId(customer = {}) {
  const deployId = String(customer.deployId || '').trim();
  if (deployId) return deployId;

  const id = String(customer.id || '').trim();
  return /^\d+$/.test(id) ? id : '';
}

class CustomerProfileSheetService {
  constructor() {
    this.baseURL = process.env.FEISHU_API_BASE || 'https://open.feishu.cn/open-apis';
    this.appId = process.env.FEISHU_APP_ID;
    this.appSecret = process.env.FEISHU_APP_SECRET;
    this.accessToken = null;
    this.tokenExpireTime = 0;
    this.sheetToken = PROFILE_SHEET_TOKEN;
    this.sheetId = PROFILE_SHEET_ID;
  }

  isConfigured() {
    return Boolean(this.appId && this.appSecret && this.sheetToken && this.sheetId);
  }

  async getAccessToken() {
    const now = Date.now();
    if (this.accessToken && now < this.tokenExpireTime) return this.accessToken;

    const response = await axios.post(`${this.baseURL}/auth/v3/app_access_token/internal`, {
      app_id: this.appId,
      app_secret: this.appSecret
    });

    if (response.data.code !== 0) {
      throw new Error(`获取飞书 token 失败：${response.data.msg}`);
    }

    this.accessToken = response.data.app_access_token;
    this.tokenExpireTime = now + (response.data.expire - 300) * 1000;
    return this.accessToken;
  }

  async readSheetValues() {
    if (!this.isConfigured()) {
      throw new Error('未配置客户 Profile 飞书表格');
    }

    const token = await this.getAccessToken();
    const range = `${this.sheetId}!A1:${MAX_COLUMNS}${MAX_ROWS}`;
    const response = await axios.get(
      `${this.baseURL}/sheets/v2/spreadsheets/${this.sheetToken}/values/${range}`,
      {
        headers: { Authorization: `Bearer ${token}` },
        validateStatus: () => true
      }
    );

    if (response.data.code !== 0) {
      throw new Error(`读取客户 Profile 表格失败：${response.data.msg || response.statusText || response.status}`);
    }

    return response.data.data?.valueRange?.values || [];
  }

  resolveColumns(headers) {
    const normalizedHeaders = headers.map(normalizeHeader);
    const result = {};

    for (const [field, aliases] of Object.entries(FIELD_ALIASES)) {
      const normalizedAliases = aliases.map(normalizeHeader);
      let index = normalizedAliases
        .map(alias => normalizedHeaders.findIndex(header => header === alias))
        .find(i => i >= 0);

      if (index === undefined || index < 0) {
        index = normalizedAliases
          .filter(alias => alias.length >= 3 && alias !== 'sc' && alias !== 'id')
          .map(alias => normalizedHeaders.findIndex(header => header.includes(alias)))
          .find(i => i >= 0);
      }

      if (index !== undefined && index >= 0) {
        result[field] = index;
      }
    }

    return result;
  }

  buildFieldValues(customer, profile) {
    return {
      customerId: customer.id,
      deployId: customer.deployId,
      customerName: customer.name,
      productLines: Array.isArray(customer.productLines) ? customer.productLines.join(', ') : customer.productLines,
      currentVersion: customer.currentVersion,
      deployRegion: customer.deployRegion,
      envStatus: customer.envStatus,
      stage: customer.stage,
      serviceLevel: customer.serviceLevel,
      serviceExpireDate: dateValue(customer.serviceExpireDate),
      sales: customer.sales,
      sc: customer.sc,
      support: customer.support,
      summary: profile.summary,
      businessBackground: profile.businessBackground,
      usageScenario: profile.usageScenario,
      keyContacts: profile.keyContacts,
      successCriteria: profile.successCriteria,
      risks: profile.risks,
      nextSteps: profile.nextSteps,
      monitoringRetentionDays: profile.monitoringRetentionDays,
      taskDataRetention: profile.taskDataRetention,
      alertConfigured: profile.alertConfigured,
      backupConfigured: profile.backupConfigured,
      clusterHaStatus: profile.clusterHaStatus,
      ntpSyncCheck: profile.ntpSyncCheck,
      idleNodes: profile.idleNodes,
      fschedVersion: profile.fschedVersion,
      authSystem: profile.authSystem,
      accountInfo: profile.accountInfo,
      customConfig: profile.customConfig,
      notes: profile.notes,
      updatedAt: new Date().toISOString().replace('T', ' ').slice(0, 19)
    };
  }

  buildProfileFromRow(row, columns) {
    const profile = {};
    const profileFields = [
      'summary',
      'businessBackground',
      'usageScenario',
      'keyContacts',
      'successCriteria',
      'risks',
      'nextSteps',
      'monitoringRetentionDays',
      'taskDataRetention',
      'alertConfigured',
      'backupConfigured',
      'clusterHaStatus',
      'ntpSyncCheck',
      'idleNodes',
      'fschedVersion',
      'authSystem',
      'accountInfo',
      'customConfig',
      'notes'
    ];

    for (const field of profileFields) {
      const colIndex = columns[field];
      if (colIndex != null) {
        profile[field] = cellToText(row[colIndex]);
      }
    }

    return profile;
  }

  findExistingRow(values, columns, customer) {
    const deployId = effectiveDeployId(customer);
    const name = String(customer.name || '').trim();

    for (let rowIndex = 1; rowIndex < values.length; rowIndex += 1) {
      const row = values[rowIndex] || [];

      if (deployId && columns.deployId != null) {
        if (cellToText(row[columns.deployId]).trim() === deployId) return rowIndex;
        continue;
      }

      if (columns.customerId != null) {
        const customerId = String(customer.id || '').trim();
        if (customerId && cellToText(row[columns.customerId]).trim() === customerId) return rowIndex;
      }

      if (name && columns.customerName != null && cellToText(row[columns.customerName]).trim() === name) {
        return rowIndex;
      }
    }

    return -1;
  }

  findLastNonEmptyRow(values) {
    for (let rowIndex = values.length - 1; rowIndex >= 1; rowIndex -= 1) {
      const row = values[rowIndex] || [];
      if (row.some(cell => cell !== null && cell !== undefined && String(cell).trim() !== '')) {
        return rowIndex;
      }
    }

    return 0;
  }

  async upsertProfile(customer, profile) {
    const values = await this.readSheetValues();
    const headers = values[0] || [];

    if (headers.length === 0) {
      throw new Error('客户 Profile 表格首行没有标题，无法按 title 写入');
    }

    const columns = this.resolveColumns(headers);
    const fieldValues = this.buildFieldValues(customer, profile);
    const existingRowIndex = this.findExistingRow(values, columns, customer);
    const targetRowNumber = existingRowIndex >= 0 ? existingRowIndex + 1 : this.findLastNonEmptyRow(values) + 2;
    const row = existingRowIndex >= 0
      ? [...(values[existingRowIndex] || [])]
      : new Array(headers.length).fill('');

    for (const [field, colIndex] of Object.entries(columns)) {
      if (Object.prototype.hasOwnProperty.call(fieldValues, field)) {
        row[colIndex] = fieldValues[field] == null ? '' : fieldValues[field];
      }
    }

    await this.writeRow(targetRowNumber, row, headers.length);

    return {
      rowNumber: targetRowNumber,
      mode: existingRowIndex >= 0 ? 'update' : 'insert',
      matchedColumns: Object.keys(columns)
    };
  }

  async getProfile(customer) {
    const values = await this.readSheetValues();
    const headers = values[0] || [];

    if (headers.length === 0) {
      throw new Error('客户 Profile 表格首行没有标题，无法按 title 读取');
    }

    const columns = this.resolveColumns(headers);
    const existingRowIndex = this.findExistingRow(values, columns, customer);
    if (existingRowIndex < 0) return null;

    return {
      rowNumber: existingRowIndex + 1,
      profile: this.buildProfileFromRow(values[existingRowIndex] || [], columns),
      matchedColumns: Object.keys(columns)
    };
  }

  async writeRow(rowNumber, row, headersLength) {
    const endColumn = columnName(headersLength - 1);
    const range = `${this.sheetId}!A${rowNumber}:${endColumn}${rowNumber}`;
    const token = await this.getAccessToken();
    const response = await axios.put(
      `${this.baseURL}/sheets/v2/spreadsheets/${this.sheetToken}/values`,
      { valueRange: { range, values: [row.slice(0, headersLength)] } },
      {
        headers: { Authorization: `Bearer ${token}` },
        validateStatus: () => true
      }
    );

    if (response.data.code !== 0) {
      throw new Error(`写入客户 Profile 表格失败：${response.data.msg || response.statusText || response.status}`);
    }
  }

  async upsertProfiles(items) {
    const values = await this.readSheetValues();
    const headers = values[0] || [];

    if (headers.length === 0) {
      throw new Error('客户 Profile 表格首行没有标题，无法按 title 写入');
    }

    const columns = this.resolveColumns(headers);
    let lastNonEmptyRowIndex = this.findLastNonEmptyRow(values);
    const results = [];

    for (const item of items) {
      const { customer, profile = {} } = item;
      const fieldValues = this.buildFieldValues(customer, profile);
      const existingRowIndex = this.findExistingRow(values, columns, customer);
      const targetRowIndex = existingRowIndex >= 0 ? existingRowIndex : lastNonEmptyRowIndex + 1;
      const targetRowNumber = targetRowIndex + 1;
      const row = existingRowIndex >= 0
        ? [...(values[existingRowIndex] || [])]
        : new Array(headers.length).fill('');

      for (const [field, colIndex] of Object.entries(columns)) {
        if (Object.prototype.hasOwnProperty.call(fieldValues, field)) {
          row[colIndex] = fieldValues[field] == null ? '' : fieldValues[field];
        }
      }

      await this.writeRow(targetRowNumber, row, headers.length);
      values[targetRowIndex] = row;
      if (existingRowIndex < 0) lastNonEmptyRowIndex = targetRowIndex;

      results.push({
        customerId: customer.id,
        customerName: customer.name,
        rowNumber: targetRowNumber,
        mode: existingRowIndex >= 0 ? 'update' : 'insert'
      });
    }

    return {
      count: results.length,
      matchedColumns: Object.keys(columns),
      results
    };
  }
}

module.exports = new CustomerProfileSheetService();
