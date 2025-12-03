const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

router.get('/ticket/:id', (req, res) => {
    const id = req.params.id;

    const pdfPath = path.join(__dirname, '..', 'public', 'tickets', `ticket_${id}.pdf`);

    // Verificar si existe
    if (!fs.existsSync(pdfPath)) {
        return res.status(404).render('error', { 
            title: "Ticket no encontrado",
            message: "El archivo PDF no existe" 
        });
    }

    return res.sendFile(pdfPath);
});

module.exports = router;
