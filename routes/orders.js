const express = require('express');
const router = express.Router();
const pool = require('../db');
const path = require('path');
const fs = require('fs');

function isAuthenticated(req, res, next) {
  if (req.session.user) return next();
  req.flash('error', 'Debes iniciar sesión');
  res.redirect('/auth/login');
}

// ============================
//   LISTA DE PEDIDOS
// ============================
router.get('/', isAuthenticated, async (req, res) => {
  try {
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC',
      [req.session.user.id]
    );

    for (let order of orders) {
      const [items] = await pool.query(`
        SELECT oi.*, p.nombre, p.imagen 
        FROM order_items oi
        JOIN products p ON oi.product_id = p.id
        WHERE oi.order_id = ?
      `, [order.id]);

      order.items = items;
    }

    res.render('orders', {
      title: 'Mis Pedidos',
      orders: orders
    });

  } catch (error) {
    console.error('Error orders:', error);
    req.flash('error', 'Error al cargar pedidos');
    res.render('orders', {
      title: 'Mis Pedidos',
      orders: []
    });
  }
});



// ==============================================
//   PÁGINA HTML QUE MUESTRA EL TICKET (BONITA)
//   /orders/ID/ticket
// ==============================================
router.get('/:id/ticket', isAuthenticated, async (req, res) => {
  const orderId = req.params.id;

  try {
    const [order] = await pool.query(
      'SELECT * FROM orders WHERE id = ? AND user_id = ?',
      [orderId, req.session.user.id]
    );

    if (order.length === 0) {
      req.flash('error', 'Pedido no encontrado');
      return res.redirect('/orders');
    }

    // Verifica que el PDF exista
    const filePath = path.join(__dirname, '..', 'public', 'tickets', `ticket_${orderId}.pdf`);

    if (!fs.existsSync(filePath)) {
      req.flash('error', 'El ticket PDF no existe');
      return res.redirect('/orders');
    }

    // Renderiza la vista HTML
    res.render('ticket', {
      title: 'Ticket de Compra',
      orderId: orderId,
      total: order[0].total   // <--- AQUÍ MANDAMOS total
    });

  } catch (error) {
    console.error('Error cargando vista ticket:', error);
    req.flash('error', 'No se pudo cargar el ticket');
    res.redirect('/orders');
  }
});



// ==============================================
//   DESCARGAR/VER PDF EN NUEVA PESTAÑA
//   /ticket/ID
// ==============================================
router.get('/ticket/:id', isAuthenticated, (req, res) => {
  const orderId = req.params.id;

  const filePath = path.join(__dirname, '..', 'public', 'tickets', `ticket_${orderId}.pdf`);

  if (!fs.existsSync(filePath)) {
    req.flash('error', 'El ticket no existe');
    return res.redirect('/orders');
  }

  // Enviar archivo PDF
  res.sendFile(filePath);
});



module.exports = router;
