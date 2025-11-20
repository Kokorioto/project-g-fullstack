import { pool } from "../config/db.js";

/**
 * Inserta un mensaje de sistema en el chat de la orden.
 * @param {object} executor - Cliente opcional (transacci��n). Si no se entrega se usa pool.
 * @param {string} orderId - UUID de la orden
 * @param {string|null} senderId - Usuario que dispara el mensaje (puede ser null para sistema)
 * @param {string} body - Texto del mensaje
 * @returns {Promise<object>} mensaje insertado
 */
export async function insertSystemMessage(executor, orderId, senderId, body) {
  const runner = executor && typeof executor.query === "function" ? executor : pool;
  const { rows } = await runner.query(
    `INSERT INTO order_messages(order_id, sender_id, body, is_system)
     VALUES ($1,$2,$3,TRUE)
     RETURNING id, order_id, sender_id, body, image_url, is_system, created_at`,
    [orderId, senderId, body]
  );
  return rows[0];
}

export default { insertSystemMessage };
