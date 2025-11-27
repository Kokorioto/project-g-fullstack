import { pool } from "../config/db.js";

const runnerFor = (executor) =>
  executor && typeof executor.query === "function" ? executor : pool;

export async function createDisputeRecord(executor, { orderId, buyerId, sellerId, reason, openedBy }) {
  const db = runnerFor(executor);
  const { rows } = await db.query(
    `INSERT INTO disputes(order_id, buyer_id, seller_id, reason, opened_by)
     VALUES ($1,$2,$3,$4,$5)
     RETURNING *`,
    [orderId, buyerId, sellerId, reason, openedBy]
  );
  return rows[0];
}

export async function getDisputeWithOrder(id) {
  const { rows } = await pool.query(
    `SELECT d.*, o.status AS order_status,
            COALESCE(m.nombre, m.username, m.email) AS moderator_name,
            COALESCE(b.nombre, b.username, b.email) AS buyer_name,
            COALESCE(s.nombre, s.username, s.email) AS seller_name
     FROM disputes d
     JOIN orders o ON o.id = d.order_id
     LEFT JOIN users m ON m.id = d.moderator_id
     LEFT JOIN users b ON b.id = d.buyer_id
     LEFT JOIN users s ON s.id = d.seller_id
     WHERE d.id=$1`,
    [id]
  );
  return rows[0] || null;
}

export async function listDisputesDb({ status, disputeId }) {
  const values = [];
  const conditions = [];
  if (disputeId) {
    values.push(disputeId);
    conditions.push(`d.id = $${values.length}`);
  }
  if (status) {
    values.push(status.toUpperCase());
    conditions.push(`UPPER(d.status::text) = $${values.length}`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const { rows } = await pool.query(
    `SELECT d.*, o.status AS order_status,
            COALESCE(m.nombre, m.username, m.email) AS moderator_name,
            COALESCE(b.nombre, b.username, b.email) AS buyer_name,
            COALESCE(s.nombre, s.username, s.email) AS seller_name
     FROM disputes d
     JOIN orders o ON o.id = d.order_id
     LEFT JOIN users m ON m.id = d.moderator_id
     LEFT JOIN users b ON b.id = d.buyer_id
     LEFT JOIN users s ON s.id = d.seller_id
     ${where}
     ORDER BY d.created_at DESC
     LIMIT 200`,
    values
  );
  return rows;
}

export async function updateDisputeStatus(executor, id, status, resolution = null) {
  const db = runnerFor(executor);
  const { rows } = await db.query(
    `UPDATE disputes
     SET status=$2, resolution=$3, updated_at=now()
     WHERE id=$1
     RETURNING *`,
    [id, status, resolution]
  );
  return rows[0] || null;
}

export async function assignDisputeModeratorDb(executor, id, moderatorId) {
  const db = runnerFor(executor);
  const { rows } = await db.query(
    `UPDATE disputes
     SET moderator_id=$2, moderator_joined_at=now()
     WHERE id=$1
     RETURNING *`,
    [id, moderatorId]
  );
  return rows[0] || null;
}

export default {
  createDisputeRecord,
  getDisputeWithOrder,
  listDisputesDb,
  updateDisputeStatus,
  assignDisputeModeratorDb,
};
