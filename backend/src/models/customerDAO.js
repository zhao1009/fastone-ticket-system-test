/**
 * 客户数据访问对象 (DAO)
 * 支持飞书文档同步 + SQLite 数据库持久化
 */

const sequelize = require('../config/database');
const { DataTypes } = require('sequelize');
const feishuDocService = require('../services/feishuDocService');

// Customer 模型定义（与 index.js 共享相同定义，避免循环依赖）
const Customer = sequelize.models.Customer || sequelize.define('Customer', {
  id: { type: DataTypes.STRING(64), primaryKey: true },
  name: { type: DataTypes.STRING(255), allowNull: false },
  deployId: { type: DataTypes.STRING(128), field: 'deploy_id' },
  productLines: { type: DataTypes.STRING(255), field: 'product_lines' },
  cloudVendor: { type: DataTypes.STRING(128), field: 'cloud_vendor' },
  deployRegion: { type: DataTypes.STRING(128), field: 'deploy_region' },
  currentVersion: { type: DataTypes.STRING(64), field: 'current_version' },
  priceVersion: { type: DataTypes.STRING(64), field: 'price_version' },
  techSupport: { type: DataTypes.STRING(64), field: 'tech_support' },
  siteDescription: { type: DataTypes.TEXT, field: 'site_description' },
  sales: { type: DataTypes.STRING(128), field: 'sales' },
  sc: { type: DataTypes.STRING(128), field: 'sc' },
  support: { type: DataTypes.STRING(128), field: 'support' },
  envStatus: { type: DataTypes.STRING(64), field: 'env_status' },
  envType: { type: DataTypes.STRING(64), field: 'env_type' },
  envCreateTime: { type: DataTypes.DATE, field: 'env_create_time' },
  licenseStatus: { type: DataTypes.STRING(64), field: 'license_status' },
  licenseExpireDate: { type: DataTypes.DATE, field: 'license_expire_date' },
  licenseRemainingDays: { type: DataTypes.INTEGER, field: 'license_remaining_days' },
  serviceLevel: {
    type: DataTypes.ENUM('标准服务', '高级服务', '定制服务'),
    defaultValue: '标准服务',
    field: 'service_level'
  },
  serviceExpireDate: { type: DataTypes.DATE, field: 'service_expire_date' },
  industry: { type: DataTypes.STRING(64), field: 'industry' },
  stage: {
    type: DataTypes.ENUM('临时', 'POC', '生产', 'pilot', 'promotion', 'mature', 'renewal'),
    defaultValue: '临时'
  },
  slaLevel: {
    type: DataTypes.ENUM('standard', 'premium', 'enterprise'),
    defaultValue: 'standard',
    field: 'sla_level'
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active'
  },
  remark: { type: DataTypes.TEXT, field: 'remark' },
  source: {
    type: DataTypes.ENUM('feishu', 'manual', 'api'),
    defaultValue: 'feishu',
    field: 'source'
  }
}, {
  tableName: 'customers',
  timestamps: true,
  createdAt: 'createdAt',
  updatedAt: 'updatedAt'
});

class CustomerDAO {
  static isDeprecatedEnvironment(envStatus) {
    return String(envStatus || '').includes('废弃');
  }

  static normalizeCustomerStatusByEnvironment(data = {}) {
    if (this.isDeprecatedEnvironment(data.envStatus)) {
      return {
        ...data,
        status: 'inactive'
      };
    }
    return data;
  }

  static normalizeServiceData(data = {}, existing = {}) {
    const hasServiceLevel = data.serviceLevel !== undefined && data.serviceLevel !== null && data.serviceLevel !== '';
    const hasServiceExpireDate = data.serviceExpireDate !== undefined;

    return {
      ...data,
      serviceLevel: hasServiceLevel
        ? data.serviceLevel
        : (existing.serviceLevel || '标准服务'),
      serviceExpireDate: hasServiceExpireDate
        ? data.serviceExpireDate
        : (existing.serviceExpireDate !== undefined ? existing.serviceExpireDate : (data.licenseExpireDate || null))
    };
  }

  static normalizeManualCustomerData(data = {}, existing = {}) {
    const normalizedData = this.normalizeCustomerStatusByEnvironment(this.normalizeServiceData({
      ...data,
      productLines: Array.isArray(data.productLines) ? data.productLines.join(',') : data.productLines
    }, existing));
    const source = data.source || existing.source || 'manual';
    if (source === 'feishu') {
      return normalizedData;
    }

    return this.normalizeCustomerStatusByEnvironment(this.normalizeServiceData({
      ...normalizedData,
      source,
      envStatus: '已废弃',
      envType: '临时',
      stage: '临时'
    }, existing));
  }

  static isInternalEnvironment(envType) {
    return String(envType || '').includes('内部');
  }

  static filterSyncableCustomers(dataList) {
    return dataList.filter(data => !this.isInternalEnvironment(data.envType));
  }

  static async deleteInternalEnvironmentCustomers(transaction) {
    const [result] = await sequelize.query(
      "DELETE FROM customers WHERE env_type LIKE '%内部%'",
      { transaction }
    );
    return result?.changes || 0;
  }

  static async normalizeEnvironmentStages(transaction) {
    const [productionResult] = await sequelize.query(
      "UPDATE customers SET stage = '生产' WHERE env_type IS NOT NULL AND (env_type LIKE '%客户%' OR env_type LIKE '%生产%') AND stage != '生产'",
      { transaction }
    );
    const [pocResult] = await sequelize.query(
      "UPDATE customers SET stage = 'POC' WHERE env_type IS NOT NULL AND env_type LIKE '%POC%' AND stage != 'POC'",
      { transaction }
    );
    return {
      production: productionResult?.changes || 0,
      poc: pocResult?.changes || 0
    };
  }

  static async markMissingFeishuCustomersDeprecated(syncableCustomers, transaction) {
    const ids = syncableCustomers.map(customer => customer.id).filter(Boolean);
    if (ids.length === 0) {
      console.warn('[CustomerDAO] 飞书同步结果为空，跳过废弃客户标记，避免误伤现有客户');
      return 0;
    }

    const [rows] = await sequelize.query(
      `SELECT COUNT(*) AS count
       FROM customers
       WHERE source = 'feishu'
         AND id NOT IN (:ids)
         AND COALESCE(env_status, '') != '已废弃'`,
      {
        replacements: { ids },
        transaction
      }
    );
    const deprecatedCount = Number(rows?.[0]?.count || 0);

    await sequelize.query(
      `UPDATE customers
       SET env_status = '已废弃', status = 'inactive', updatedAt = datetime('now')
       WHERE source = 'feishu'
         AND id NOT IN (:ids)
         AND COALESCE(env_status, '') != '已废弃'`,
      {
        replacements: { ids },
        transaction
      }
    );
    return deprecatedCount;
  }

  static async normalizeDeprecatedCustomerStatuses(transaction) {
    const [result] = await sequelize.query(
      `UPDATE customers
       SET status = 'inactive', updatedAt = datetime('now')
       WHERE env_status LIKE '%废弃%'
         AND status != 'inactive'`,
      { transaction }
    );
    return result?.changes || 0;
  }

  /**
   * 获取所有客户（优先从数据库读取）
   */
  static async findAll(options = {}) {
    try {
      const customers = await Customer.findAll({
        where: options.where || {},
        attributes: options.attributes || undefined,
        order: [['createdAt', 'DESC']]
      });
      return customers.map(c => c.toJSON());
    } catch (error) {
      console.error('[CustomerDAO] findAll error:', error.message);
      return [];
    }
  }

  /**
   * 根据 ID 查找客户
   */
  static async findByPk(id) {
    try {
      const customer = await Customer.findByPk(id);
      return customer ? customer.toJSON() : null;
    } catch (error) {
      console.error('[CustomerDAO] findByPk error:', error.message);
      return null;
    }
  }

  /**
   * 根据条件查找单个客户
   */
  static async findOne(options = {}) {
    try {
      const customer = await Customer.findOne({
        where: options.where || {}
      });
      return customer ? customer.toJSON() : null;
    } catch (error) {
      console.error('[CustomerDAO] findOne error:', error.message);
      return null;
    }
  }

  /**
   * 创建客户（写入数据库）
   */
  static async create(data) {
    try {
      const customer = await Customer.create(this.normalizeManualCustomerData(data));
      console.log('[CustomerDAO] 创建客户:', customer.id);
      return customer.toJSON();
    } catch (error) {
      console.error('[CustomerDAO] create error:', error.message);
      throw error;
    }
  }

  /**
   * 更新客户（支持 upsert）
   */
  static async upsert(data) {
    try {
      const upsertData = this.normalizeManualCustomerData(data);
      const [customer, created] = await Customer.upsert(upsertData, {
        conflictColumns: ['id']
      });
      console.log(`[CustomerDAO] ${created ? '创建' : '更新'}客户:`, customer.id);
      return customer.toJSON();
    } catch (error) {
      console.error('[CustomerDAO] upsert error:', error.message);
      throw error;
    }
  }

  /**
   * 批量创建/更新客户（用于飞书同步）
   */
  static async bulkCreate(dataList) {
    try {
      const syncableCustomers = this.filterSyncableCustomers(dataList);
      // 使用事务批量插入或更新
      const result = await sequelize.transaction(async (t) => {
        const results = [];
        for (const data of syncableCustomers) {
          const existing = await Customer.findByPk(data.id, { transaction: t });
          // 序列化数组字段为字符串
          const serializedData = this.normalizeCustomerStatusByEnvironment(this.normalizeServiceData({
            ...data,
            source: 'feishu',
            productLines: Array.isArray(data.productLines) ? data.productLines.join(',') : data.productLines
          }, existing ? existing.toJSON() : {}));
          try {
            const [customer] = await Customer.upsert(serializedData, { transaction: t });
            results.push(customer.toJSON());
          } catch (err) {
            console.error('[CustomerDAO] upsert error for customer:', data.id, data.name, err.message);
            console.error('Data:', JSON.stringify(serializedData, null, 2));
            throw err;
          }
        }
        const deprecated = await this.markMissingFeishuCustomersDeprecated(syncableCustomers, t);
        if (deprecated > 0) {
          console.log(`[CustomerDAO] 已标记 ${deprecated} 个飞书缺失客户为已废弃`);
        }
        const inactiveNormalized = await this.normalizeDeprecatedCustomerStatuses(t);
        if (inactiveNormalized > 0) {
          console.log(`[CustomerDAO] 已将 ${inactiveNormalized} 个已废弃客户状态改为不活跃`);
        }
        return results;
      });
      console.log(`[CustomerDAO] 批量同步 ${result.length} 个客户，跳过内部环境 ${dataList.length - syncableCustomers.length} 个`);
      return result;
    } catch (error) {
      console.error('[CustomerDAO] bulkCreate error:', error.message);
      throw error;
    }
  }

  /**
   * 更新客户
   */
  static async update(id, data) {
    try {
      const customer = await Customer.findByPk(id);
      if (!customer) {
        throw new Error('客户不存在');
      }
      await customer.update(this.normalizeManualCustomerData(data, customer.toJSON()));
      console.log('[CustomerDAO] 更新客户:', id);
      return customer.toJSON();
    } catch (error) {
      console.error('[CustomerDAO] update error:', error.message);
      throw error;
    }
  }

  /**
   * 删除客户
   */
  static async delete(id) {
    try {
      await sequelize.transaction(async (transaction) => {
        const customer = await Customer.findByPk(id, { transaction });
        if (!customer) {
          throw new Error('客户不存在');
        }

        // Tickets keep a redundant customer_name for history. Clear only the
        // foreign-key column so deleting a customer does not break old cases.
        await sequelize.query(
          'UPDATE tickets SET customer_id = NULL WHERE customer_id = ?',
          { replacements: [id], transaction }
        );

        const [legacyTicketTables] = await sequelize.query(
          "SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'tickets_old'",
          { transaction }
        );
        if (legacyTicketTables.length > 0) {
          await sequelize.query(
            'UPDATE tickets_old SET customer_id = NULL WHERE customer_id = ?',
            { replacements: [id], transaction }
          );
        }

        await customer.destroy({ transaction });
      });
      console.log('[CustomerDAO] 删除客户:', id);
      return true;
    } catch (error) {
      console.error('[CustomerDAO] delete error:', error.message);
      throw error;
    }
  }

  /**
   * 搜索客户
   */
  static async search(keyword) {
    try {
      const { QueryTypes } = require('sequelize');
      const customers = await sequelize.query(
        `SELECT * FROM customers
         WHERE name LIKE :keyword
            OR id LIKE :keyword
            OR deploy_id LIKE :keyword
            OR sales LIKE :keyword
         ORDER BY createdAt DESC`,
        {
          replacements: { keyword: `%${keyword}%` },
          type: QueryTypes.SELECT
        }
      );
      return customers;
    } catch (error) {
      console.error('[CustomerDAO] search error:', error.message);
      return [];
    }
  }

  /**
   * 获取客户选项列表（用于下拉选择）
   */
  static async getOptions() {
    try {
      const customers = await Customer.findAll({
        where: { status: 'active' },
        attributes: ['id', 'name', 'deployId', 'stage', 'productLines', 'currentVersion', 'deployRegion', 'siteDescription', 'envStatus', 'serviceLevel', 'serviceExpireDate'],
        order: [['name', 'ASC']]
      });
      return customers
        .map(c => c.toJSON())
        .filter(c => c.envStatus !== '已废弃')
        .map(c => ({
          value: c.id,
          label: c.name,
          deployId: c.deployId,
          stage: c.stage,
          productLines: c.productLines,
          currentVersion: c.currentVersion,
          platformVersion: c.currentVersion,
          deployRegion: c.deployRegion,
          siteDescription: c.siteDescription,
          serviceLevel: c.serviceLevel,
          serviceExpireDate: c.serviceExpireDate
        }));
    } catch (error) {
      console.error('[CustomerDAO] getOptions error:', error.message);
      return [];
    }
  }

  /**
   * 根据名称查找客户
   */
  static async findByName(name) {
    try {
      const customer = await Customer.findOne({
        where: { name }
      });
      return customer ? customer.toJSON() : null;
    } catch (error) {
      console.error('[CustomerDAO] findByName error:', error.message);
      return null;
    }
  }

  /**
   * 从飞书同步客户数据到数据库
   */
  static async syncFromFeishu() {
    try {
      // 从飞书获取最新数据
      const feishuCustomers = await feishuDocService.fetchCustomers();

      const deleted = await this.deleteInternalEnvironmentCustomers();
      if (deleted > 0) {
        console.log(`[CustomerDAO] 已清理内部环境客户 ${deleted} 个`);
      }

      // 批量写入数据库
      const result = await this.bulkCreate(feishuCustomers);

      const normalized = await this.normalizeEnvironmentStages();
      if (normalized.production > 0 || normalized.poc > 0) {
        console.log(`[CustomerDAO] 已规范化客户阶段：生产 ${normalized.production} 个，POC ${normalized.poc} 个`);
      }

      const inactiveNormalized = await this.normalizeDeprecatedCustomerStatuses();
      if (inactiveNormalized > 0) {
        console.log(`[CustomerDAO] 已将 ${inactiveNormalized} 个已废弃客户状态改为不活跃`);
      }

      console.log(`[CustomerDAO] 飞书同步完成，共 ${result.length} 个客户`);
      return result;
    } catch (error) {
      console.error('[CustomerDAO] syncFromFeishu error:', error.message);
      throw error;
    }
  }

  /**
   * 强制刷新客户数据（从飞书重新同步）
   */
  static async forceSync() {
    return await this.syncFromFeishu();
  }

  /**
   * 获取缓存状态（兼容旧接口）
   */
  static getCacheStatus() {
    return feishuDocService.getCacheStatus();
  }

  /**
   * 获取数据库客户统计
   */
  static async getStats() {
    try {
      const { QueryTypes } = require('sequelize');
      const stats = await sequelize.query(
        `SELECT
          COUNT(*) as total,
          COUNT(CASE WHEN status = 'active' THEN 1 END) as active,
          COUNT(CASE WHEN status = 'inactive' THEN 1 END) as inactive,
          COUNT(CASE WHEN source = 'feishu' THEN 1 END) as fromFeishu,
          COUNT(CASE WHEN source = 'manual' THEN 1 END) as manual
        FROM customers`,
        { type: QueryTypes.SELECT }
      );
      return stats[0];
    } catch (error) {
      console.error('[CustomerDAO] getStats error:', error.message);
      return null;
    }
  }

  static async getFieldOptions() {
    const { QueryTypes } = require('sequelize');
    const fields = {
      cloudVendor: 'cloud_vendor',
      stage: 'stage',
      slaLevel: 'sla_level',
      serviceLevel: 'service_level',
      status: 'status',
      envStatus: 'env_status',
      envType: 'env_type',
      licenseStatus: 'license_status'
    };
    const labelMaps = {
      slaLevel: {
        standard: '标准',
        premium: '高级',
        enterprise: '企业'
      },
      status: {
        active: '活跃',
        inactive: '非活跃'
      },
      serviceLevel: {
        '标准服务': '标准服务',
        '高级服务': '高级服务',
        '定制服务': '定制服务'
      }
    };
    const result = {};

    for (const [key, column] of Object.entries(fields)) {
      const rows = await sequelize.query(
        `SELECT ${column} AS value, COUNT(*) AS count
         FROM customers
         WHERE ${column} IS NOT NULL AND TRIM(${column}) != ''
         GROUP BY ${column}
         ORDER BY count DESC, ${column}`,
        { type: QueryTypes.SELECT }
      );
      result[key] = rows.map(row => ({
        value: row.value,
        label: labelMaps[key]?.[row.value] || row.value,
        count: row.count
      }));
    }

    return result;
  }
}

module.exports = CustomerDAO;
