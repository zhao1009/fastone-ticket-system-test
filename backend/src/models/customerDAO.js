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
  industry: { type: DataTypes.STRING(64), field: 'industry' },
  stage: {
    type: DataTypes.ENUM('POC', 'pilot', 'promotion', 'mature', 'renewal'),
    defaultValue: 'POC'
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
      const customer = await Customer.create({
        ...data,
        source: data.source || 'manual'
      });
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
      const [customer, created] = await Customer.upsert(data, {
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
      // 使用事务批量插入或更新
      const result = await sequelize.transaction(async (t) => {
        const results = [];
        for (const data of dataList) {
          // 序列化数组字段为字符串
          const serializedData = {
            ...data,
            source: 'feishu',
            productLines: Array.isArray(data.productLines) ? data.productLines.join(',') : data.productLines
          };
          try {
            const [customer] = await Customer.upsert(serializedData, { transaction: t });
            results.push(customer.toJSON());
          } catch (err) {
            console.error('[CustomerDAO] upsert error for customer:', data.id, data.name, err.message);
            console.error('Data:', JSON.stringify(serializedData, null, 2));
            throw err;
          }
        }
        return results;
      });
      console.log(`[CustomerDAO] 批量同步 ${result.length} 个客户`);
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
      await customer.update(data);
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
      const customer = await Customer.findByPk(id);
      if (!customer) {
        throw new Error('客户不存在');
      }
      await customer.destroy();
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
        attributes: ['id', 'name', 'stage', 'productLines', 'currentVersion', 'deployRegion', 'siteDescription'],
        order: [['name', 'ASC']]
      });
      return customers.map(c => ({
        value: c.id,
        label: c.name,
        stage: c.stage,
        productLines: c.productLines,
        currentVersion: c.currentVersion,
        platformVersion: c.currentVersion,
        deployRegion: c.deployRegion,
        siteDescription: c.siteDescription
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

      // 批量写入数据库
      const result = await this.bulkCreate(feishuCustomers);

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
}

module.exports = CustomerDAO;
