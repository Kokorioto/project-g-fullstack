import { pool } from '../config/db.js';

export async function notify(userId, type, payload) {
  await pool.query(
    'INSERT INTO notifications(user_id, type, payload) VALUES ($1,$2,$3)',
    [userId, type, payload ? JSON.stringify(payload) : null]
  );
}

export async function listNotifications(req, res, next) {
  try {
    const r = await pool.query('SELECT * FROM notifications WHERE user_id=$1 ORDER BY id DESC LIMIT 50', [req.user.id]);
    res.json(r.rows);
  } catch (e) { next(e); }
}

export async function markRead(req, res, next) {
  try {
    await pool.query('UPDATE notifications SET read_at=now() WHERE id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
}

export default { notify, listNotifications, markRead };

