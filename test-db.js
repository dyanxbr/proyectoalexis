require('dotenv').config();
const mysql = require('mysql2/promise');

async function testConnection() {
  try {
    console.log('🔄 Conectando a la base de datos...\n');
    
    const connection = await mysql.createConnection({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      port: process.env.DB_PORT
    });

    console.log('✅ Conexión exitosa!\n');
    
    const [rows] = await connection.query('SELECT COUNT(*) as total FROM products');
    console.log(`📦 Productos en la base de datos: ${rows[0].total}\n`);
    
    await connection.end();
    console.log('✅ Test completado\n');
    
  } catch (error) {
    console.error('❌ Error de conexión:', error.message);
  }
}

testConnection();