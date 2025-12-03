require('dotenv').config();
const mysql = require('mysql2/promise');

console.log('🔄 Configurando pool de conexiones...');

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

// Verificar conexión al iniciar
(async () => {
  try {
    const connection = await pool.getConnection();
    console.log('✅ Base de datos MySQL conectada');
    connection.release();
  } catch (err) {
    console.error('❌ Error al conectar a la base de datos:', err.message);
    console.error('🔍 Verifica tus credenciales en el archivo .env');
  }
})();

module.exports = pool;