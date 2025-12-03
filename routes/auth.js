const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const pool = require('../db');

// Mostrar registro
router.get('/register', (req, res) => {
  res.render('auth/register', { title: 'Registro' });
});

// Procesar registro CON TARJETA
router.post('/register', async (req, res) => {
  const { nombre, email, password, password_confirm, card_number, card_holder, expiry_date, cvv } = req.body;

  try {
    if (!nombre || !email || !password || !password_confirm) {
      req.flash('error', 'Todos los campos son obligatorios');
      return res.redirect('/auth/register');
    }

    if (password !== password_confirm) {
      req.flash('error', 'Las contraseñas no coinciden');
      return res.redirect('/auth/register');
    }

    if (password.length < 6) {
      req.flash('error', 'La contraseña debe tener al menos 6 caracteres');
      return res.redirect('/auth/register');
    }

    // Validar datos de tarjeta
    if (!card_number || !card_holder || !expiry_date || !cvv) {
      req.flash('error', 'Debes agregar una tarjeta para continuar');
      return res.redirect('/auth/register');
    }

    if (card_number.length !== 16) {
      req.flash('error', 'Número de tarjeta inválido');
      return res.redirect('/auth/register');
    }

    if (cvv.length < 3 || cvv.length > 4) {
      req.flash('error', 'CVV inválido');
      return res.redirect('/auth/register');
    }

    const [users] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (users.length > 0) {
      req.flash('error', 'El email ya está registrado');
      return res.redirect('/auth/register');
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const connection = await pool.getConnection();
    
    try {
      await connection.beginTransaction();

      // Insertar usuario
      const [userResult] = await connection.query(
        'INSERT INTO users (nombre, email, password) VALUES (?, ?, ?)',
        [nombre, email, hashedPassword]
      );

      const userId = userResult.insertId;

      // Insertar tarjeta por defecto
      await connection.query(
        'INSERT INTO user_cards (user_id, card_number, card_holder, expiry_date, cvv, is_default) VALUES (?, ?, ?, ?, ?, 1)',
        [userId, card_number, card_holder, expiry_date, cvv]
      );

      await connection.commit();

      req.flash('success', 'Registro exitoso. Inicia sesión');
      res.redirect('/auth/login');
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Error registro:', error);
    req.flash('error', 'Error al registrar');
    res.redirect('/auth/register');
  }
});

// Mostrar login
router.get('/login', (req, res) => {
  res.render('auth/login', { title: 'Iniciar Sesión' });
});

// Procesar login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    if (!email || !password) {
      req.flash('error', 'Completa todos los campos');
      return res.redirect('/auth/login');
    }

    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);

    if (users.length === 0) {
      req.flash('error', 'Credenciales incorrectas');
      return res.redirect('/auth/login');
    }

    const user = users[0];
    const match = await bcrypt.compare(password, user.password);

    if (!match) {
      req.flash('error', 'Credenciales incorrectas');
      return res.redirect('/auth/login');
    }

    req.session.user = {
      id: user.id,
      nombre: user.nombre,
      email: user.email
    };

    req.flash('success', `Bienvenido ${user.nombre}`);
    res.redirect('/');
  } catch (error) {
    console.error('Error login:', error);
    req.flash('error', 'Error al iniciar sesión');
    res.redirect('/auth/login');
  }
});

// Cerrar sesión
router.get('/logout', (req, res) => {
  req.session.destroy(() => {
    res.redirect('/');
  });
});

module.exports = router;