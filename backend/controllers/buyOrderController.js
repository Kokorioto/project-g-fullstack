import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

const parsePrice = (value) => {
  if (value == null || value === "") return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0) {
    throw Object.assign(new Error("Precio objetivo inválido"), { status: 422 });
  }
  return num;
};

export async function createBuyOrder(req, res, next) {
  const buyerId = req.user.id;
  const { game, item_name, description, target_price } = req.body || {};
  if (!game || !item_name) {
    return res.status(422).json({ message: "game e item_name son obligatorios" });
  }
  try {
    const parsedPrice = parsePrice(target_price);
    const { rows } = await pool.query(
      `INSERT INTO buy_orders(buyer_id, game, item_name, description, target_price)
       VALUES ($1,$2,$3,$4,$5)
       RETURNING *`,
      [
        buyerId,
        String(game).trim(),
        String(item_name).trim(),
        description ? String(description).trim() : null,
        parsedPrice,
      ]
    );
    await logAudit(buyerId, "BUY_ORDER_CREATE", "buy_order", rows[0].id, null);
    return res.status(201).json(rows[0]);
  } catch (err) {
    next(err);
  }
}

export async function listBuyOrders(req, res, next) {
  try {
    const { status = "OPEN", game, min_price, max_price } = req.query || {};
    const values = [];
    const where = [];

    if (status) {
      values.push(status);
      where.push(`status=$${values.length}`);
    }
    if (game) {
      values.push(`%${String(game).toLowerCase()}%`);
      where.push(`LOWER(game) LIKE $${values.length}`);
    }
    if (min_price) {
      const min = parsePrice(min_price);
      values.push(min);
      where.push(`(target_price IS NULL OR target_price >= $${values.length})`);
    }
    if (max_price) {
      const max = parsePrice(max_price);
      values.push(max);
      where.push(`(target_price IS NULL OR target_price <= $${values.length})`);
    }

    const sqlWhere = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const query = `SELECT * FROM buy_orders ${sqlWhere} ORDER BY created_at DESC LIMIT 200`;
    const { rows } = await pool.query(query, values);
    return res.json(rows);
  } catch (err) {
    next(err);
  }
}

export async function listMyBuyOrders(req, res, next) {
  try {
    const { rows } = await pool.query(
      `SELECT * FROM buy_orders WHERE buyer_id=$1 ORDER BY created_at DESC`,
      [req.user.id]
    );
    return res.json(rows);
  } catch (err) {
    next(err);
  }
}

export async function cancelBuyOrder(req, res, next) {
  const buyerId = req.user.id;
  const { id } = req.params;
  try {
    const { rows } = await pool.query(
      `SELECT * FROM buy_orders WHERE id=$1`,
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "Orden de compra no existe" });
    }
    const order = rows[0];
    if (String(order.buyer_id) !== String(buyerId)) {
      return res.status(403).json({ message: "No autorizado" });
    }
    if (order.status !== "OPEN") {
      return res.status(409).json({ message: "Solo puedes cancelar órdenes abiertas" });
    }
    const updated = await pool.query(
      `UPDATE buy_orders SET status='CANCELLED', updated_at=now() WHERE id=$1 RETURNING *`,
      [id]
    );
    await logAudit(buyerId, "BUY_ORDER_CANCEL", "buy_order", id, null);
    return res.json(updated.rows[0]);
  } catch (err) {
    next(err);
  }
}

export default {
  createBuyOrder,
  listBuyOrders,
  listMyBuyOrders,
  cancelBuyOrder,
};
