import { pool } from "../config/db.js";

export const createOrder = async (req, res) => {
  const buyerId = req.user?.id;
  const { productId, quantity = 1 } = req.body || {};

  if (!buyerId) {
    return res.status(401).json({ message: "Usuario no autenticado" });
  }
  if (!productId || !Number.isFinite(Number(quantity)) || Number(quantity) <= 0) {
    return res.status(400).json({ message: "Producto o cantidad inválida" });
  }

  try {
    const { rows: products } = await pool.query(
      "SELECT id, price, name FROM products WHERE id = $1",
      [productId]
    );
    if (products.length === 0) {
      return res.status(404).json({ message: "Producto no encontrado" });
    }

    const unitPrice = Number(products[0].price);
    const q = Number(quantity);

    const { rows } = await pool.query(
      `INSERT INTO orders_simple (buyer_id, product_id, quantity, unit_price_clp, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING id, buyer_id, product_id, quantity, unit_price_clp, status, created_at`,
      [buyerId, productId, q, unitPrice]
    );

    return res.status(201).json(rows[0]);
  } catch (error) {
    console.error("Error al crear orden", error);
    return res.status(500).json({ message: "No se pudo crear la orden" });
  }
};

export const listMyOrders = async (req, res) => {
  const buyerId = req.user?.id;
  if (!buyerId) {
    return res.status(401).json({ message: "Usuario no autenticado" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT o.id, o.quantity, o.unit_price_clp, o.status, o.created_at,
              p.id as product_id, p.name, p.price, COALESCE(p.thumbnail_url, p.image_url, '') as image_url
       FROM orders_simple o
       JOIN products p ON p.id = o.product_id
       WHERE o.buyer_id = $1
       ORDER BY o.created_at DESC`,
      [buyerId]
    );
    return res.json(rows);
  } catch (error) {
    console.error("Error al listar órdenes", error);
    return res.status(500).json({ message: "No se pudieron listar las órdenes" });
  }
};

