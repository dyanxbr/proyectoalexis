const express = require('express');
const router = express.Router();
const pool = require('../db');

router.get('/', async (req, res) => {
  try {
    const [products] = await pool.query('SELECT * FROM products ORDER BY nombre ASC');
    res.render('products', { 
      title: 'Productos',
      products: products 
    });
  } catch (error) {
    console.error('Error products:', error);
    req.flash('error', 'Error al cargar productos');
    res.render('products', { 
      title: 'Productos',
      products: [] 
    });
  }
});

module.exports = router;