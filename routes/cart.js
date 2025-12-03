const express = require('express');
const router = express.Router();
const pool = require('../db');
const PDFDocument = require('pdfkit');
const fs = require('fs');
const path = require('path');

function isAuthenticated(req, res, next) {
  if (req.session.user) return next();
  req.flash('error', 'Debes iniciar sesión para agregar productos al carrito');
  res.redirect('/auth/login');
}

router.get('/', (req, res) => {
  res.render('cart', {
    title: 'Carrito',
    cart: req.session.cart || {}
  });
});

router.post('/add', isAuthenticated, async (req, res) => {
  const { product_id } = req.body;

  try {
    const [products] = await pool.query('SELECT * FROM products WHERE id = ?', [product_id]);

    if (products.length === 0) {
      return res.json({ success: false, message: 'Producto no encontrado' });
    }

    const product = products[0];

    if (product.stock <= 0) {
      return res.json({ success: false, message: 'Sin stock disponible' });
    }

    if (!req.session.cart) req.session.cart = {};

    if (req.session.cart[product_id]) {
      if (req.session.cart[product_id].cantidad >= product.stock) {
        return res.json({ success: false, message: 'No hay más stock disponible' });
      }
      req.session.cart[product_id].cantidad++;
    } else {
      req.session.cart[product_id] = {
        id: product.id,
        nombre: product.nombre,
        precio: parseFloat(product.precio),
        imagen: product.imagen,
        cantidad: 1,
        stock: product.stock
      };
    }

    const cartCount = Object.values(req.session.cart).reduce(
      (sum, item) => sum + item.cantidad,
      0
    );

    return res.json({
      success: true,
      message: 'Producto agregado al carrito',
      cartCount: cartCount
    });
  } catch (error) {
    console.error('Error al agregar:', error);
    return res.json({ success: false, message: 'Error al agregar producto' });
  }
});

router.post('/update', (req, res) => {
  const { product_id, action } = req.body;

  if (!req.session.cart || !req.session.cart[product_id]) {
    return res.json({ success: false, message: 'Producto no encontrado' });
  }

  if (action === 'increase') {
    if (req.session.cart[product_id].cantidad >= req.session.cart[product_id].stock) {
      return res.json({ success: false, message: 'Stock insuficiente' });
    }
    req.session.cart[product_id].cantidad++;
  } else if (action === 'decrease') {
    if (req.session.cart[product_id].cantidad > 1) {
      req.session.cart[product_id].cantidad--;
    } else {
      delete req.session.cart[product_id];
    }
  }

  const total = Object.values(req.session.cart).reduce(
    (sum, item) => sum + (item.precio * item.cantidad),
    0
  );

  res.json({
    success: true,
    cart: req.session.cart,
    total: total.toFixed(2)
  });
});

router.post('/remove', (req, res) => {
  const { product_id } = req.body;

  if (req.session.cart && req.session.cart[product_id]) {
    delete req.session.cart[product_id];
  }

  const total = Object.values(req.session.cart || {}).reduce(
    (sum, item) => sum + (item.precio * item.cantidad),
    0
  );

  res.json({
    success: true,
    cart: req.session.cart || {},
    total: total.toFixed(2)
  });
});

router.get('/checkout', isAuthenticated, async (req, res) => {
  const cart = req.session.cart;

  if (!cart || Object.keys(cart).length === 0) {
    req.flash('error', 'El carrito está vacío');
    return res.redirect('/cart');
  }

  try {
    const [cards] = await pool.query(
      'SELECT * FROM user_cards WHERE user_id = ? ORDER BY is_default DESC',
      [req.session.user.id]
    );

    const total = Object.values(cart).reduce(
      (sum, item) => sum + (item.precio * item.cantidad),
      0
    );

    res.render('checkout', {
      title: 'Finalizar Compra',
      cart,
      cards,
      total: total.toFixed(2),
      btnStyles: 'display: inline-block; margin-top: 15px; padding: 10px 20px; color: #fff; background-color: #ff5722; border: none; border-radius: 5px; text-decoration: none; font-weight: bold; cursor: pointer; font-size: 16px;'
    });

  } catch (error) {
    console.error('Error checkout:', error);
    req.flash('error', 'Error al cargar checkout');
    res.redirect('/cart');
  }
});

router.post('/process-payment', isAuthenticated, async (req, res) => {
  const { card_id, new_card } = req.body;
  const cart = req.session.cart;

  if (!cart || Object.keys(cart).length === 0) {
    req.flash('error', 'El carrito está vacío');
    return res.redirect('/cart');
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    let finalCardId = card_id;

    if (new_card === 'true') {
      const { card_number, card_holder, expiry_date, cvv, set_default } = req.body;

      if (set_default === 'on') {
        await connection.query(
          'UPDATE user_cards SET is_default = 0 WHERE user_id = ?',
          [req.session.user.id]
        );
      }

      const [insertResult] = await connection.query(
        `INSERT INTO user_cards 
         (user_id, card_number, card_holder, expiry_date, cvv, is_default) 
         VALUES (?, ?, ?, ?, ?, ?)`,
        [req.session.user.id, card_number, card_holder, expiry_date, cvv, set_default === 'on' ? 1 : 0]
      );

      finalCardId = insertResult.insertId;
    }

    const total = Object.values(cart).reduce(
      (sum, item) => sum + (item.precio * item.cantidad),
      0
    );

    const [orderResult] = await connection.query(
      'INSERT INTO orders (user_id, card_id, total) VALUES (?, ?, ?)',
      [req.session.user.id, finalCardId, total]
    );

    const orderId = orderResult.insertId;

    for (const item of Object.values(cart)) {
      await connection.query(
        `INSERT INTO order_items (order_id, product_id, cantidad, precio_unit)
         VALUES (?, ?, ?, ?)`,
        [orderId, item.id, item.cantidad, item.precio]
      );

      await connection.query(
        'UPDATE products SET stock = stock - ? WHERE id = ?',
        [item.cantidad, item.id]
      );
    }

    await connection.commit();

    await generateTicketPDF(orderId, req.session.user, cart, total);

    req.session.cart = {};

    return res.render('payment_success', {
      orderId: orderId,
      redirectTo: '/products'
    });

  } catch (error) {
    await connection.rollback();
    console.error('Error payment:', error);
    req.flash('error', 'Error al procesar el pago');
    res.redirect('/cart/checkout');
  } finally {
    connection.release();
  }
});

async function generateTicketPDF(orderId, user, cart, total) {
  return new Promise((resolve, reject) => {

    const fileName = `ticket_${orderId}.pdf`;
    const filePath = path.join(__dirname, '..', 'public', 'tickets', fileName);

    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const doc = new PDFDocument({ margin: 50 });
    const stream = fs.createWriteStream(filePath);

    doc.pipe(stream);

    doc.fontSize(22).text('FRUTERÍA', { align: 'center' });
    doc.fontSize(10).text('Ticket de Compra', { align: 'center' });
    doc.moveDown();
    doc.text(`Orden #${orderId}`, { align: 'right' });
    doc.text(`Fecha: ${new Date().toLocaleString('es-MX')}`, { align: 'right' });
    doc.text(`Cliente: ${user.nombre}`, { align: 'right' });
    doc.moveDown();

    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown();

    doc.fontSize(12).text('Productos', { underline: true });
    doc.moveDown();

    Object.values(cart).forEach(item => {
      doc.fontSize(10);
      doc.text(`${item.nombre}`, 50, doc.y);
      doc.text(`${item.cantidad} x $${item.precio.toFixed(2)}`, 300, doc.y);
      doc.text(`$${(item.cantidad * item.precio).toFixed(2)}`, 450, doc.y);
      doc.moveDown();
    });

    doc.moveDown();
    doc.moveTo(50, doc.y).lineTo(550, doc.y).stroke();
    doc.moveDown();

    doc.fontSize(14).text(`TOTAL: $${total.toFixed(2)}`, { align: 'right' });

    doc.moveDown(2);
    doc.fontSize(9).text('¡Gracias por tu compra!', { align: 'center' });

    doc.end();

    stream.on('finish', resolve);
    stream.on('error', reject);
  });
}

module.exports = router;