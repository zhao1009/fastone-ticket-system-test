#!/usr/bin/env node
/**
 * 客户数据同步脚本
 * 手动触发从飞书文档同步客户数据到本地缓存
 * 
 * 用法:
 *   node scripts/sync-customers.js
 *   node scripts/sync-customers.js --verbose
 *   node scripts/sync-customers.js --check
 */

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });

const feishuDocService = require('../src/services/feishuDocService');

// 解析命令行参数
const args = process.argv.slice(2);
const verbose = args.includes('--verbose');
const checkOnly = args.includes('--check');

async function main() {
  console.log('========================================');
  console.log('Ticket System - 客户数据同步工具');
  console.log('========================================\n');

  // 检查配置
  console.log('配置检查:');
  console.log(`  数据源类型: ${process.env.FEISHU_CUSTOMER_DATA_SOURCE || '未配置'}`);
  console.log(`  多维表格Token: ${process.env.FEISHU_CUSTOMER_BITABLE_TOKEN ? '已配置' : '未配置'}`);
  console.log(`  表格ID: ${process.env.FEISHU_CUSTOMER_TABLE_ID || '未配置'}`);
  console.log(`  电子表格Token: ${process.env.FEISHU_CUSTOMER_SHEET_TOKEN ? '已配置' : '未配置'}`);
  console.log(`  飞书AppID: ${process.env.FEISHU_APP_ID ? '已配置' : '未配置'}`);
  console.log();

  if (checkOnly) {
    // 仅检查缓存状态
    const status = feishuDocService.getCacheStatus();
    console.log('缓存状态:');
    console.log(`  客户数量: ${status.size}`);
    console.log(`  最后同步: ${status.lastSync || '从未同步'}`);
    console.log(`  缓存过期: ${status.isExpired ? '是' : '否'}`);
    console.log(`  缓存TTL: ${status.ttl}ms`);
    return;
  }

  try {
    console.log('开始同步客户数据...\n');
    
    const startTime = Date.now();
    const customers = await feishuDocService.forceSync();
    const duration = Date.now() - startTime;

    console.log(`\n✅ 同步成功!`);
    console.log(`   客户数量: ${customers.length}`);
    console.log(`   耗时: ${duration}ms`);

    if (verbose && customers.length > 0) {
      console.log('\n客户列表预览 (前5条):');
      customers.slice(0, 5).forEach((c, i) => {
        console.log(`  ${i + 1}. ${c.name} (${c.id})`);
        console.log(`     阶段: ${c.stage}, 区域: ${c.deployRegion}, 版本: ${c.platformVersion}`);
        if (c.productLines && c.productLines.length > 0) {
          console.log(`     产品线: ${c.productLines.join(', ')}`);
        }
      });
      
      if (customers.length > 5) {
        console.log(`  ... 还有 ${customers.length - 5} 条记录`);
      }
    }

    // 显示缓存状态
    const status = feishuDocService.getCacheStatus();
    console.log(`\n缓存状态: 共 ${status.size} 个客户`);

  } catch (error) {
    console.error('\n❌ 同步失败!');
    console.error(`   错误: ${error.message}`);
    
    if (verbose) {
      console.error('\n详细错误:');
      console.error(error);
    }
    
    process.exit(1);
  }
}

main().then(() => {
  console.log('\n========================================');
  console.log('同步完成');
  console.log('========================================');
  process.exit(0);
}).catch(err => {
  console.error('未处理的错误:', err);
  process.exit(1);
});
