import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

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

    const created = rows[0];
    await logAudit(buyerId, "create_order", "orders_simple", created.id, { productId, quantity: q, unitPrice });
    return res.status(201).json(created);
  } catch (error) {
    console.error("Error al crear orden", error);
    return res.status(500).json({ message: "No se pudo crear la orden" });
  }
};

export const payOrder = async (req, res) => {
  const buyerId = req.user?.id;
  const { id } = req.params;
  if (!buyerId) return res.status(401).json({ message: "Usuario no autenticado" });
  try {
    // Verificar que la orden sea del comprador
    const { rows: found } = await pool.query(
      `SELECT id, status FROM orders_simple WHERE id = $1 AND buyer_id = $2`,
      [id, buyerId]
    );
    if (found.length === 0) return res.status(404).json({ message: "Orden no encontrada" });
    if (found[0].status !== "pending") return res.status(400).json({ message: "La orden ya fue procesada" });

    // Simular pasarela: aprobar siempre en modo demo
    await pool.query(`UPDATE orders_simple SET status = 'paid' WHERE id = $1`, [id]);
    await logAudit(buyerId, "pay_order_demo", "orders_simple", id, { provider: "demo", result: "approved" });
    return res.json({ ok: true, status: "paid", provider: "demo" });
  } catch (e) {
    console.error("Error en pago demo", e);
    return res.status(500).json({ message: "No se pudo procesar el pago" });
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

export const listMySales = async (req, res) => {
  const sellerId = req.user?.id;
  if (!sellerId) {
    return res.status(401).json({ message: "Usuario no autenticado" });
  }
  try {
    const { rows } = await pool.query(
      `SELECT 
         o.id,
         o.quantity,
         o.unit_price_clp,
         (o.unit_price_clp * o.quantity) AS total_clp,
         o.status,
         o.created_at,
         p.id AS product_id,
         p.name AS product_name,
         COALESCE(p.thumbnail_url, p.image_url, '') AS image_url,
         u.id AS buyer_id,
         COALESCE(u.nombre, u.username, u.email) AS buyer_name,
         u.email AS buyer_email
       FROM orders_simple o
       JOIN products p ON p.id = o.product_id
       JOIN users u ON u.id = o.buyer_id
       WHERE p.seller_id = $1
       ORDER BY o.created_at DESC`,
      [sellerId]
    );

    const mask = (email) => {
      if (!email || typeof email !== 'string') return '';
      const [local, domain] = email.split('@');
      if (!domain) return email;
      const visible = local.slice(0, 2);
      return `${visible}***@${domain}`;
    };

    const data = rows.map((r) => ({
      id: r.id,
      quantity: r.quantity,
      unit_price_clp: r.unit_price_clp,
      total_clp: r.total_clp,
      status: r.status,
      created_at: r.created_at,
      product: {
        id: r.product_id,
        name: r.product_name,
        image_url: r.image_url,
      },
      buyer: {
        id: r.buyer_id,
        name: r.buyer_name,
        email_masked: mask(r.buyer_email),
      },
    }));

    return res.json(data);
  } catch (error) {
    console.error("Error al listar ventas", error);
    return res.status(500).json({ message: "No se pudieron listar las ventas" });
  }
};
