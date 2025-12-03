require('dotenv').config();

console.log('🔍 Verificando configuración...\n');
console.log('DB_HOST:', process.env.DB_HOST);
console.log('DB_USER:', process.env.DB_USER);
console.log('DB_NAME:', process.env.DB_NAME);
console.log('DB_PORT:', process.env.DB_PORT);
console.log('SESSION_SECRET:', process.env.SESSION_SECRET ? '✅ Configurado' : '❌ No configurado');
console.log('\n✅ Todo correcto!\n');