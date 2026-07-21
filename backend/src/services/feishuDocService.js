/**
 * 飞书文档客户信息服务
 * 从飞书文档同步客户数据到数据库
 */

const dotenv = require('dotenv');
const path = require('path');
// 加载环境变量
dotenv.config({ path: path.join(__dirname, '../../.env') });

const axios = require('axios');

class FeishuDocService {
  constructor() {
    this.baseURL = process.env.FEISHU_API_BASE || 'https://open.feishu.cn/open-apis';
    this.appId = process.env.FEISHU_APP_ID;
    this.appSecret = process.env.FEISHU_APP_SECRET;
    this.accessToken = null;
    this.tokenExpireTime = 0;

    // 飞书文档配置 - 存储客户信息的文档
    this.docConfig = {
      // 默认使用多维表格，可通过环境变量配置
      bitableToken: process.env.FEISHU_CUSTOMER_BITABLE_TOKEN,
      tableId: process.env.FEISHU_CUSTOMER_TABLE_ID,
      // 或者使用电子表格
      sheetToken: process.env.FEISHU_CUSTOMER_SHEET_TOKEN,
      sheetId: process.env.FEISHU_CUSTOMER_SHEET_ID,
      // 数据格式配置
      dataSource: process.env.FEISHU_CUSTOMER_DATA_SOURCE || 'bitable' // 'bitable' | 'sheet'
    };

    // 本地内存缓存（用于快速访问）
    this.customerCache = new Map();
    this.cacheTimestamp = 0;
    this.cacheTTL = parseInt(process.env.CUSTOMER_CACHE_TTL) || 5 * 60 * 1000; // 默认 5 分钟
  }

  /**
   * 获取飞书访问令牌
   */
  async getAccessToken() {
    const now = Date.now();
    if (this.accessToken && now < this.tokenExpireTime) {
      return this.accessToken;
    }

    try {
      const response = await axios.post(`${this.baseURL}/auth/v3/app_access_token/internal`, {
        app_id: this.appId,
        app_secret: this.appSecret
      });

      if (response.data.code === 0) {
        this.accessToken = response.data.app_access_token;
        this.tokenExpireTime = now + (response.data.expire - 300) * 1000; // 提前 5 分钟过期
        return this.accessToken;
      } else {
        throw new Error(`获取 token 失败：${response.data.msg}`);
      }
    } catch (error) {
      console.error('获取飞书 token 失败:', error.message);
      throw error;
    }
  }

  /**
   * 从飞书多维表格获取客户数据
   */
  async fetchCustomersFromBitable() {
    const token = await this.getAccessToken();
    const customers = [];
    let pageToken = null;

    try {
      do {
        const params = new URLSearchParams();
        params.append('page_size', '500');
        if (pageToken) params.append('page_token', pageToken);

        const response = await axios.get(
          `${this.baseURL}/bitable/v1/apps/${this.docConfig.bitableToken}/tables/${this.docConfig.tableId}/records?${params}`,
          {
            headers: { 'Authorization': `Bearer ${token}` }
          }
        );

        if (response.data.code === 0) {
          const records = response.data.data.items || [];

          for (const record of records) {
            const customer = this.parseCustomerRecord(record);
            if (customer) customers.push(customer);
          }

          pageToken = response.data.data.page_token;
          if (!response.data.data.has_more) break;
        } else {
          throw new Error(`获取数据失败：${response.data.msg}`);
        }
      } while (pageToken);

      return customers;
    } catch (error) {
      console.error('从多维表格获取客户数据失败:', error.message);
      throw error;
    }
  }

  /**
   * 从飞书电子表格获取客户数据
   */
  async fetchCustomersFromSheet() {
    const token = await this.getAccessToken();

    try {
      // 读取电子表格数据
      const range = this.docConfig.sheetId ? `${this.docConfig.sheetId}!A1:Z1000` : 'A1:Z1000';
      const response = await axios.get(
        `${this.baseURL}/sheets/v2/spreadsheets/${this.docConfig.sheetToken}/values/${range}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      if (response.data.code === 0) {
        const values = response.data.data.valueRange.values || [];
        if (values.length < 2) return []; // 至少需要表头和一行数据

        const headers = values[0];
        const customers = [];

        for (let i = 1; i < values.length; i++) {
          const row = values[i];
          const customer = this.parseCustomerFromSheetRow(headers, row);
          if (customer) customers.push(customer);
        }

        return customers;
      } else {
        throw new Error(`获取数据失败：${response.data.msg}`);
      }
    } catch (error) {
      console.error('从电子表格获取客户数据失败:', error.message);
      throw error;
    }
  }

  /**
   * 解析多维表格记录为客户对象
   */
  parseCustomerRecord(record) {
    const fields = record.fields;
    if (!fields) return null;

    // 支持多种字段命名方式
    const getField = (names) => {
      for (const name of names) {
        if (fields[name] !== undefined && fields[name] !== null && fields[name] !== '') {
          return fields[name];
        }
      }
      return null;
    };

    const customerId = getField(['客户 ID', '部署 ID', '客户编号', 'ID', 'id', 'CustID', '客户代码']);
    if (!customerId) return null; // 必须有客户 ID
    const envType = getField(['环境类型', 'env_type', 'EnvType']);
    if (this.isInternalEnvironment(envType)) return null;

    const licenseExpireDate = this.parseDate(getField(['License 到期时间', 'license_expire_date', 'LicenseExpireDate']));

    return {
      id: String(customerId).trim(),
      name: getField(['客户名称', '客户', 'Name', 'name', '客户公司', '公司名称']) || '未命名客户',
      // 飞书文档特有字段
      deployId: getField(['部署 ID', 'deploy_id', 'DeployID']),
      productLines: this.parseProductLines(getField(['产品线', 'ProductLines', '购买产品', 'productLines', '产品'])),
      cloudVendor: getField(['云厂商', 'cloud_vendor', 'CloudVendor', '云服务商']),
      deployRegion: getField(['部署区域', 'Region', '区域', 'deployRegion', '部署地区']),
      currentVersion: getField(['当前部署版本', 'current_version', 'CurrentVersion', '版本']),
      priceVersion: getField(['价格版本', 'price_version', 'PriceVersion']),
      techSupport: getField(['技术支持', 'tech_support', 'TechSupport']),
      siteDescription: getField(['站点描述', 'site_description', 'SiteDescription']),
      sales: getField(['销售', 'sales', 'Sales']),
      sc: getField(['SC', 'sc', 'Sc']),
      support: getField(['Support', 'support', 'Support']),
      envStatus: getField(['环境状态', 'env_status', 'EnvStatus']),
      envType,
      envCreateTime: this.parseDate(getField(['环境创建时间', 'env_create_time', 'EnvCreateTime'])),
      licenseStatus: getField(['License 状态', 'license_status', 'LicenseStatus']),
      licenseExpireDate,
      licenseRemainingDays: getField(['License 剩余天数', 'license_remaining_days', 'LicenseRemainingDays']),
      serviceLevel: '标准服务',
      serviceExpireDate: licenseExpireDate,
      // 通用字段
      stage: this.stageFromEnvironment(envType) || this.normalizeStage(getField(['客户阶段', 'Stage', '阶段', 'stage'])),
      slaLevel: getField(['SLA 等级', 'SLA', 'slaLevel']) || 'standard',
      remark: getField(['备注', 'Remark', '备注信息', 'remark']),
      status: this.normalizeStatus(getField(['状态', 'Status', '客户状态', 'status']))
    };
  }

  /**
   * 解析电子表格行为客户对象
   */
  parseCustomerFromSheetRow(headers, row) {
    const getField = (possibleNames) => {
      for (const name of possibleNames) {
        const normalizedName = name.toLowerCase().replace(/\s+/g, '');
        const index = headers.findIndex(h => {
          if (!h) return false;
          const normalizedHeader = h.toString().toLowerCase().replace(/\s+/g, '');
          return normalizedHeader.includes(normalizedName);
        });
        if (index !== -1 && row[index]) {
          return row[index];
        }
      }
      return null;
    };

    // 获取各个字段的值
    const customerName = getField(['客户名称', '客户', 'Name', 'name', '客户公司']);
    const deployIdValue = getField(['部署 ID', 'deploy_id', '部署 id']);
    const productIdValue = getField(['产品线', 'ProductLines', '购买产品']);

    // 客户 ID 优先使用"部署 ID"列的值（如果没有单独的客户 ID 列）
    const customerId = deployIdValue || getField(['客户 ID', 'ID', 'id', 'CustID']);
    if (!customerId) return null;
    const envType = getField(['环境类型', 'env_type']);
    if (this.isInternalEnvironment(envType)) return null;

    const licenseExpireDate = this.parseDate(getField(['License 到期时间', 'license_expire_date']));

    return {
      id: String(customerId).trim(),
      name: customerName || '未命名客户',
      // 飞书文档特有字段
      deployId: deployIdValue,
      productLines: this.parseProductLines(productIdValue),
      cloudVendor: getField(['云厂商', 'cloud_vendor']),
      deployRegion: getField(['部署区域', 'Region', '区域']),
      currentVersion: getField(['当前部署版本', 'current_version']),
      priceVersion: getField(['价格版本', 'price_version']),
      techSupport: getField(['技术支持', 'tech_support']),
      siteDescription: getField(['站点描述', 'site_description']),
      sales: getField(['销售', 'sales']),
      sc: getField(['SC', 'sc']),
      support: getField(['Support', 'support']),
      envStatus: getField(['环境状态', 'env_status']),
      envType,
      envCreateTime: this.parseDate(getField(['环境创建时间', 'env_create_time'])),
      licenseStatus: getField(['License 状态', 'license_status']),
      licenseExpireDate,
      licenseRemainingDays: getField(['License 剩余天数', 'license_remaining_days']),
      serviceLevel: '标准服务',
      serviceExpireDate: licenseExpireDate,
      // 通用字段
      stage: this.stageFromEnvironment(envType) || this.normalizeStage(getField(['客户阶段', 'Stage', '阶段'])),
      slaLevel: getField(['SLA 等级', 'SLA']) || 'standard',
      remark: getField(['备注', 'Remark']),
      status: this.normalizeStatus(getField(['状态', 'Status']))
    };
  }

  /**
   * 标准化客户阶段
   */
  normalizeStage(stage) {
    if (!stage) return 'POC';
    const stageMap = {
      'poc': 'POC', 'POC': 'POC', '试用': 'POC', '测试': 'POC',
      '生产': '生产', '客户': '生产', '客户环境': '生产', 'production': '生产', 'prod': '生产',
      'pilot': 'pilot', 'Pilot': 'pilot', '试点': 'pilot',
      'promotion': 'promotion', '推广': 'promotion', '推广期': 'promotion',
      'mature': 'mature', '成熟': 'mature', '成熟期': 'mature',
      'renewal': 'renewal', '续约': 'renewal', '续约期': 'renewal'
    };
    return stageMap[String(stage).toLowerCase()] || 'POC';
  }

  isInternalEnvironment(envType) {
    return String(envType || '').includes('内部');
  }

  stageFromEnvironment(envType) {
    const value = String(envType || '').toLowerCase();
    if (!value) return null;
    if (value.includes('poc')) return 'POC';
    if (value.includes('客户') || value.includes('生产') || value.includes('production') || value.includes('prod')) {
      return '生产';
    }
    return null;
  }

  /**
   * 标准化客户状态
   */
  normalizeStatus(status) {
    if (!status) return 'active';
    const activeValues = ['active', '正常', '使用中', '活跃'];
    const inactiveValues = ['inactive', '禁用', '停用', '离线'];
    const lowerStatus = String(status).toLowerCase();
    if (activeValues.some(v => lowerStatus.includes(v.toLowerCase()))) return 'active';
    if (inactiveValues.some(v => lowerStatus.includes(v.toLowerCase()))) return 'inactive';
    return 'active'; // 默认活跃
  }

  /**
   * 解析日期字符串
   */
  parseDate(dateStr) {
    if (!dateStr) return null;
    if (dateStr instanceof Date) return dateStr;

    // 处理 "2023/05/16 17:41:39" 格式
    const match = String(dateStr).match(/(\d{4})\/(\d{2})\/(\d{2})\s*(\d{2}):?(\d{2})?:?(\d{2})?/);
    if (match) {
      const [, year, month, day, hour = '0', minute = '0', second = '0'] = match;
      return new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}`);
    }

    // 处理 "2024/06/30" 格式（无时间）
    const dateOnly = String(dateStr).match(/(\d{4})\/(\d{2})\/(\d{2})/);
    if (dateOnly) {
      const [, year, month, day] = dateOnly;
      return new Date(`${year}-${month}-${day}`);
    }

    // 处理 "永不失效" 等特殊值
    if (String(dateStr).includes('永不')) return null;

    return new Date(dateStr);
  }

  /**
   * 解析产品线字段
   */
  parseProductLines(value) {
    if (!value) return [];
    if (Array.isArray(value)) return value;
    if (typeof value === 'string') {
      // 尝试解析 JSON 数组
      try {
        const parsed = JSON.parse(value);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        // 不是 JSON，按逗号分隔
        return value.split(/[,，;；]/).map(s => s.trim()).filter(s => s);
      }
    }
    return [];
  }

  /**
   * 同步客户数据到本地缓存和数据库
   */
  async syncCustomers() {
    try {
      let customers;

      if (this.docConfig.dataSource === 'sheet' && this.docConfig.sheetToken) {
        customers = await this.fetchCustomersFromSheet();
      } else if (this.docConfig.bitableToken && this.docConfig.tableId) {
        customers = await this.fetchCustomersFromBitable();
      } else {
        console.warn('[FeishuDocService] 未配置飞书文档数据源，使用空客户列表');
        customers = [];
      }

      // 更新内存缓存
      this.customerCache.clear();
      for (const customer of customers) {
        this.customerCache.set(customer.id, customer);
      }
      this.cacheTimestamp = Date.now();

      console.log(`[FeishuDocService] 成功同步 ${customers.length} 个客户`);
      return customers;
    } catch (error) {
      console.error('[FeishuDocService] 同步客户数据失败:', error.message);
      // 如果缓存还有数据，继续使用缓存
      if (this.customerCache.size > 0) {
        console.log('[FeishuDocService] 使用缓存数据，共', this.customerCache.size, '个客户');
        return Array.from(this.customerCache.values());
      }
      throw error;
    }
  }

  /**
   * 从飞书获取客户数据（供 DAO 调用）
   */
  async fetchCustomers() {
    if (this.docConfig.dataSource === 'sheet' && this.docConfig.sheetToken) {
      return await this.fetchCustomersFromSheet();
    } else if (this.docConfig.bitableToken && this.docConfig.tableId) {
      return await this.fetchCustomersFromBitable();
    }
    return [];
  }

  /**
   * 获取所有客户（带缓存）
   */
  async getAllCustomers() {
    const now = Date.now();
    if (now - this.cacheTimestamp > this.cacheTTL || this.customerCache.size === 0) {
      await this.syncCustomers();
    }
    return Array.from(this.customerCache.values());
  }

  /**
   * 根据 ID 获取客户
   */
  async getCustomerById(id) {
    const customers = await this.getAllCustomers();
    return customers.find(c => c.id === id) || null;
  }

  /**
   * 根据名称获取客户（支持模糊匹配）
   */
  async getCustomerByName(name) {
    const customers = await this.getAllCustomers();
    const lowerName = name.toLowerCase();
    return customers.find(c =>
      c.name.toLowerCase() === lowerName ||
      c.name.toLowerCase().includes(lowerName)
    ) || null;
  }

  /**
   * 搜索客户
   */
  async searchCustomers(keyword) {
    const customers = await this.getAllCustomers();
    if (!keyword) return customers;

    const lowerKeyword = keyword.toLowerCase();
    return customers.filter(c =>
      c.name.toLowerCase().includes(lowerKeyword) ||
      c.id.toLowerCase().includes(lowerKeyword) ||
      (c.contactName && c.contactName.toLowerCase().includes(lowerKeyword))
    );
  }

  /**
   * 获取客户列表（用于下拉选择）
   */
  async getCustomerOptions() {
    const customers = await this.getAllCustomers();
    return customers
      .filter(c => c.status === 'active' && c.envStatus !== '已废弃')
      .map(c => ({
        value: c.id,
        label: c.name,
        // 附加信息供前端使用
        stage: c.stage,
        productLines: c.productLines,
        platformVersion: c.currentVersion,
        deployRegion: c.deployRegion
      }))
      .sort((a, b) => a.label.localeCompare(b.label, 'zh-CN'));
  }

  /**
   * 手动触发同步（可用于定时任务）
   */
  async forceSync() {
    this.cacheTimestamp = 0; // 强制过期缓存
    return await this.syncCustomers();
  }

  /**
   * 获取缓存状态
   */
  getCacheStatus() {
    return {
      size: this.customerCache.size,
      lastSync: this.cacheTimestamp ? new Date(this.cacheTimestamp).toISOString() : null,
      isExpired: Date.now() - this.cacheTimestamp > this.cacheTTL,
      ttl: this.cacheTTL
    };
  }
}

// 导出单例
module.exports = new FeishuDocService();
