const { Sequelize } = require('sequelize');

const sequelize = new Sequelize({
  dialect: 'sqlite',
  storage: './database.sqlite',
  logging: false
});

async function addPasswordColumn() {
  try {
    // 检查列是否存在
    const tableInfo = await sequelize.getQueryInterface().describeTable('engineers');
    
    if (!tableInfo.password) {
      await sequelize.getQueryInterface().addColumn('engineers', 'password', {
        type: Sequelize.STRING(255),
        allowNull: false,
        defaultValue: '123456'
      });
      console.log('Password column added successfully');
    } else {
      console.log('Password column already exists');
    }
    
    // 更新所有现有用户的密码
    const [engineers] = await sequelize.query("SELECT * FROM engineers");
    for (const engineer of engineers) {
      if (!engineer.password || engineer.password === '123456') {
        const newPassword = engineer.email === 'admin@example.com' ? 'admin123' : '123456';
        await sequelize.query(
          `UPDATE engineers SET password = '${newPassword}' WHERE id = '${engineer.id}'`
        );
        console.log(`Updated password for ${engineer.email}`);
      }
    }
    
    process.exit(0);
  } catch (error) {
    console.error('Error:', error);
    process.exit(1);
  }
}

addPasswordColumn();
