import { pool } from "../config/db.js";
import { logAudit } from "../utils/audit.js";

const parseAmount = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
};

const getUserWalletRow = async (userId, { forUpdate = false } = {}) => {
  const { rows } = await pool.query(
    `SELECT wallet_balance_clp, premium_plan, premium_since, premium_until
     FROM users
     WHERE id=$1 ${forUpdate ? "FOR UPDATE" : ""}`,
    [userId]
  );
  return rows[0] || null;
};

export async function getWallet(req, res, next) {
  const userId = req.user.id;
  try {
    const userRow = await getUserWalletRow(userId);
    if (!userRow) return res.status(404).json({ message: "Usuario no encontrado" });

    const { rows: txRows } = await pool.query(
      `SELECT id, type, amount_clp, reference, note, created_at
       FROM wallet_transactions
       WHERE user_id=$1
       ORDER BY created_at DESC
       LIMIT 50`,
      [userId]
    );
    const transactions = txRows.map((tx) => ({
      ...tx,
      amount_clp: Number(tx.amount_clp),
    }));

    return res.json({
      balance_clp: Number(userRow.wallet_balance_clp || 0),
      wallet_balance_clp: Number(userRow.wallet_balance_clp || 0),
      currency: "CLP",
      premium_plan: userRow.premium_plan || "free",
      premium_since: userRow.premium_since,
      premium_until: userRow.premium_until,
      transactions,
    });
  } catch (err) {
    return next(err);
  }
}

export async function creditWallet(req, res, next) {
  const userId = req.user.id;
  const amount = parseAmount(req.body?.amount_clp ?? req.body?.amount);
  const reference = req.body?.reference || null;
  const note = req.body?.note || "Recarga manual";

  if (!amount) return res.status(422).json({ message: "Monto inválido" });

  try {
    await pool.query("BEGIN");
    const userRow = await getUserWalletRow(userId, { forUpdate: true });
    if (!userRow) {
      await pool.query("ROLLBACK");
      return res.status(404).json({ message: "Usuario no encontrado" });
    }

    const { rows: updated } = await pool.query(
      `UPDATE users
       SET wallet_balance_clp = wallet_balance_clp + $1,
           updated_at = now()
       WHERE id=$2
       RETURNING wallet_balance_clp`,
      [amount, userId]
    );
    const newBalance = Number(updated[0].wallet_balance_clp || 0);
    await pool.query(
      `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
       VALUES ($1,$2,$3,$4,$5)`,
      [userId, "CREDIT_MANUAL", amount, reference, note]
    );
    await logAudit(userId, "WALLET_CREDIT", "wallet", userId, { amount, reference });
    await pool.query("COMMIT");
    return res.status(201).json({ balance_clp: newBalance, wallet_balance_clp: newBalance });
  } catch (err) {
    await pool.query("ROLLBACK");
    return next(err);
  }
}

export async function debitWallet(req, res, next) {
  const userId = req.user.id;
  const amount = parseAmount(req.body?.amount_clp ?? req.body?.amount);
  const reference = req.body?.reference || null;
  const note = req.body?.note || "Débito de wallet";

  if (!amount) return res.status(422).json({ message: "Monto inválido" });

  try {
    await pool.query("BEGIN");
    const userRow = await getUserWalletRow(userId, { forUpdate: true });
    if (!userRow) {
      await pool.query("ROLLBACK");
      return res.status(404).json({ message: "Usuario no encontrado" });
    }
    const currentBalance = Number(userRow.wallet_balance_clp || 0);
    if (currentBalance < amount) {
      await pool.query("ROLLBACK");
      return res.status(409).json({ message: "No tienes saldo suficiente" });
    }

    const { rows: updated } = await pool.query(
      `UPDATE users
       SET wallet_balance_clp = wallet_balance_clp - $1,
           updated_at = now()
       WHERE id=$2
       RETURNING wallet_balance_clp`,
      [amount, userId]
    );
    const newBalance = Number(updated[0].wallet_balance_clp || 0);
    await pool.query(
      `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
       VALUES ($1,$2,$3,$4,$5)`,
      [userId, "DEBIT_MANUAL", -amount, reference, note]
    );
    await logAudit(userId, "WALLET_DEBIT", "wallet", userId, { amount, reference });
    await pool.query("COMMIT");
    return res.json({ balance_clp: newBalance, wallet_balance_clp: newBalance });
  } catch (err) {
    await pool.query("ROLLBACK");
    return next(err);
  }
}

export default {
  getWallet,
  creditWallet,
  debitWallet,
};
