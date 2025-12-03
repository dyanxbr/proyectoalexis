require('dotenv').config();
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const path = require('path');
const flash = require('connect-flash');

const app = express();
const PORT = process.env.PORT || 3000;

console.log('🔄 Iniciando aplicación...');

// Importar pool después de las variables de entorno
const pool = require('./db');

// SESSION STORE
const sessionStore = new MySQLStore({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  clearExpired: true,
  checkExpirationInterval: 900000,
  expiration: 86400000
});

console.log('✅ Session store configurado');

// EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middlewares
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Archivos estáticos
app.use(express.static(path.join(__dirname, 'public')));
app.use('/tickets', express.static(path.join(__dirname, 'public', 'tickets')));

console.log('✅ Middlewares configurados');

// Sesiones
app.use(session({
  key: 'carrito.sid',
  secret: process.env.SESSION_SECRET || 'secret_super_seguro_2024',
  store: sessionStore,
  resave: false,
  saveUninitialized: false,
  cookie: { 
    maxAge: 1000 * 60 * 60 * 24,
    httpOnly: true,
    secure: false
  }
}));

app.use(flash());

console.log('✅ Sesiones configuradas');

// Variables globales
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  res.locals.messages = req.flash();
  
  if (!req.session.cart) {
    req.session.cart = {};
  }
  
  res.locals.cart = req.session.cart;
  res.locals.cartCount = Object.values(req.session.cart).reduce(
    (sum, item) => sum + (item.cantidad || 0), 
    0
  );
  
  next();
});

// RUTAS
console.log('🔄 Cargando rutas...');

try {
  app.use('/', require('./routes/products'));
  app.use('/auth', require('./routes/auth'));
  app.use('/cart', require('./routes/cart'));
  app.use('/orders', require('./routes/orders'));

  // 👉 Ruta del ticket
  app.use('/', require('./routes/ticket'));

  console.log('✅ Rutas cargadas');
} catch (error) {
  console.error('❌ Error al cargar rutas:', error.message);
  process.exit(1);
}

// 👉 AQUI AGREGO LA PÁGINA DE ÉXITO DEL PAGO
app.get('/payment_success', (req, res) => {
  res.render('payment_success', { title: 'Pago exitoso' });
});

// Error 404
app.use((req, res) => {
  res.status(404).render('error', { 
    title: 'Página no encontrada',
    message: 'La página que buscas no existe' 
  });
});

// Error 500
app.use((err, req, res, next) => {
  console.error('❌ Error del servidor:', err.stack);
  res.status(500).render('error', { 
    title: 'Error del servidor',
    message: 'Algo salió mal. Intenta más tarde.' 
  });
});

// Iniciar servidor
app.listen(PORT, () => {
  console.log('\n╔════════════════════════════════════════╗');
  console.log('║    🚀 SERVIDOR INICIADO EXITOSAMENTE  ║');
  console.log('╠════════════════════════════════════════╣');
  console.log(`║    🌐 URL: http://localhost:${PORT}       ║`);
  console.log('║    📦 Base de datos: Conectada         ║');
  console.log('║    ✅ Estado: Funcionando              ║');
  console.log('╚════════════════════════════════════════╝\n');
  console.log('💡 Presiona CTRL+C para detener el servidor\n');
});

// Errores no capturados
process.on('uncaughtException', (error) => {
  console.error('\n❌ Error crítico no capturado:', error.message);
  console.error(error.stack);
  process.exit(1);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('\n❌ Promise rechazada sin manejar:', reason);
  process.exit(1);
});
