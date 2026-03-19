/**
 * 数据库迁移脚本：创建带索引的新表并迁移数据
 * 
 * 步骤：
 * 1. 创建新表（带索引）
 * 2. 迁移数据
 * 3. 重命名表
 */

const { Sequelize, DataTypes } = require('sequelize');
const path = require('path');

// 数据库配置
const DB_PATH = process.env.DB_STORAGE || './database.sqlite';

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: DB_PATH,
  logging: console.log
});

async function migrate() {
  const transaction = await sequelize.transaction();
  
  try {
    console.log('========== 开始数据库迁移 ==========');
    console.log('数据库路径:', DB_PATH);
    
    // 检查旧表是否存在
    const [tables] = await sequelize.query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='tickets'",
      { transaction }
    );
    
    if (tables.length === 0) {
      console.log('tickets 表不存在，无需迁移');
      await transaction.commit();
      return;
    }
    
    console.log('\n1. 创建新表 tickets_new（带索引）...');
    
    // 创建新表
    await sequelize.query(`
      CREATE TABLE tickets_new (
        id VARCHAR(32) PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        customer_id VARCHAR(64),
        customer_name VARCHAR(128),
        channel VARCHAR(20) NOT NULL,
        channel_user_id VARCHAR(128),
        session_id VARCHAR(128),
        priority VARCHAR(2) DEFAULT 'P2',
        stage VARCHAR(20),
        product_line VARCHAR(64),
        platform_version VARCHAR(32),
        deploy_region VARCHAR(32),
        category VARCHAR(64),
        status VARCHAR(20) DEFAULT 'pending',
        assignee_id VARCHAR(64),
        assignee_name VARCHAR(128),
        assigned_at DATETIME,
        resolved_at DATETIME,
        sla_deadline DATETIME,
        createdAt DATETIME NOT NULL,
        updatedAt DATETIME NOT NULL
      )
    `, { transaction });
    
    // 创建索引
    console.log('   创建索引...');
    await sequelize.query('CREATE INDEX idx_tickets_status ON tickets_new(status)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_priority ON tickets_new(priority)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_assignee_id ON tickets_new(assignee_id)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_customer_id ON tickets_new(customer_id)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_createdAt ON tickets_new(createdAt)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_resolved_at ON tickets_new(resolved_at)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_status_assignee ON tickets_new(status, assignee_id)', { transaction });
    await sequelize.query('CREATE INDEX idx_tickets_customer_created ON tickets_new(customer_id, createdAt)', { transaction });
    
    console.log('\n2. 迁移数据...');
    const [countResult] = await sequelize.query(
      'SELECT COUNT(*) as count FROM tickets',
      { transaction }
    );
    const totalCount = countResult[0].count;
    console.log(`   需要迁移 ${totalCount} 条工单记录`);
    
    // 分批迁移数据
    const BATCH_SIZE = 100;
    let migratedCount = 0;
    
    while (migratedCount < totalCount) {
      await sequelize.query(`
        INSERT INTO tickets_new
        SELECT * FROM tickets
        ORDER BY id
        LIMIT ${BATCH_SIZE} OFFSET ${migratedCount}
      `, { transaction });
      
      migratedCount += BATCH_SIZE;
      const progress = Math.min((migratedCount / totalCount) * 100, 100).toFixed(1);
      console.log(`   已迁移 ${Math.min(migratedCount, totalCount)}/${totalCount} 条 (${progress}%)`);
    }
    
    console.log('\n3. 创建 messages 新表...');
    
    // 检查 messages 表
    const [msgTables] = await sequelize.query(
      "SELECT name FROM sqlite_master WHERE type='table' AND name='messages'",
      { transaction }
    );
    
    if (msgTables.length > 0) {
      await sequelize.query(`
        CREATE TABLE messages_new (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          ticket_id VARCHAR(32) NOT NULL,
          sender_type VARCHAR(20) NOT NULL,
          sender_id VARCHAR(64) NOT NULL,
          sender_name VARCHAR(128),
          content TEXT NOT NULL,
          content_type VARCHAR(20) DEFAULT 'text',
          attachments JSON,
          source_channel VARCHAR(32),
          visibility VARCHAR(10) DEFAULT 'public',
          createdAt DATETIME NOT NULL
        )
      `, { transaction });
      
      // 创建索引
      console.log('   创建 messages 索引...');
      await sequelize.query('CREATE INDEX idx_messages_ticket_id ON messages_new(ticket_id)', { transaction });
      await sequelize.query('CREATE INDEX idx_messages_sender_id ON messages_new(sender_id)', { transaction });
      await sequelize.query('CREATE INDEX idx_messages_createdAt ON messages_new(createdAt)', { transaction });
      await sequelize.query('CREATE INDEX idx_messages_ticket_created ON messages_new(ticket_id, createdAt)', { transaction });
      
      // 迁移 messages 数据
      const [msgCountResult] = await sequelize.query(
        'SELECT COUNT(*) as count FROM messages',
        { transaction }
      );
      const msgTotalCount = msgCountResult[0].count;
      console.log(`   需要迁移 ${msgTotalCount} 条消息记录`);
      
      if (msgTotalCount > 0) {
        await sequelize.query(`
          INSERT INTO messages_new
          SELECT * FROM messages
        `, { transaction });
        console.log(`   已迁移 ${msgTotalCount} 条消息记录`);
      }
      
      // 重命名 messages 表
      console.log('\n4. 重命名 messages 表...');
      await sequelize.query('ALTER TABLE messages RENAME TO messages_old', { transaction });
      await sequelize.query('ALTER TABLE messages_new RENAME TO messages', { transaction });
      console.log('   messages 表迁移完成');
    }
    
    // 重命名 tickets 表
    console.log('\n5. 重命名 tickets 表...');
    await sequelize.query('ALTER TABLE tickets RENAME TO tickets_old', { transaction });
    await sequelize.query('ALTER TABLE tickets_new RENAME TO tickets', { transaction });
    
    console.log('\n========== 迁移完成 ==========');
    console.log('新表已创建并包含索引：');
    console.log('- tickets (带 8 个索引)');
    console.log('- messages (带 4 个索引)');
    console.log('\n旧表已重命名为：');
    console.log('- tickets_old');
    console.log('- messages_old (如果存在)');
    console.log('\n请在确认数据无误后，手动删除旧表：');
    console.log('  DROP TABLE tickets_old;');
    console.log('  DROP TABLE messages_old;');
    
    await transaction.commit();
    console.log('\n✅ 迁移成功！');
    
  } catch (error) {
    await transaction.rollback();
    console.error('\n❌ 迁移失败:', error.message);
    console.error(error.stack);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 执行迁移
migrate();
