const express = require('express');
const router = express.Router();
const pool = require('../config/db');

router.post('/', async (req, res) => {
  const { name, description, price } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO products(name, description, price) VALUES($1, $2, $3) RETURNING *',
      [name, description, price]
    );
    res.status(201).json(result.rows[0]);
  } catch {
    res.status(400).json({ error: 'Error al publicar producto' });
  }
});

router.get('/', async (_req, res) => {
  const result = await pool.query('SELECT * FROM products');
  res.json(result.rows);
});

module.exports = router;
