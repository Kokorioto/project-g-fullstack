import { pool as defaultPool } from "../config/db.js";

export const PLATFORM_EMAIL = "platform@projectg.local";
export const PLATFORM_NAME = "Project G Platform";

const normalizeAmount = (value) => {
  const num = Number(value);
  if (!Number.isFinite(num)) return 0;
  // Mantener centavos si alguna tabla usa NUMERIC(14,2)
  return Math.round(num * 100) / 100;
};

async function ensurePlatformUser(client = defaultPool) {
  const { rows } = await client.query(
    "SELECT id FROM users WHERE email=$1 LIMIT 1",
    [PLATFORM_EMAIL]
  );
  if (rows.length > 0) return rows[0].id;

  const insert = await client.query(
    `INSERT INTO users(
        email, username, nombre, role, is_verified, is_system, wallet_balance_clp, password_hash, status
     ) VALUES ($1,$2,$3,'admin',TRUE,TRUE,0,
               '$2b$10$1cF1y4o8nS6DKxL7Bz.vGe4V/5z9pjbLlOR99tONBZ1F1CZoSba3G',
               'active')
     RETURNING id`,
    [PLATFORM_EMAIL, PLATFORM_NAME, PLATFORM_NAME]
  );
  return insert.rows[0].id;
}

export async function getPlatformUserId(client = defaultPool) {
  return ensurePlatformUser(client);
}

async function adjustPlatformBalance({
  client = defaultPool,
  amount,
  type,
  reference = null,
  note = null,
}) {
  const isPooledClient = typeof client.release === "function";
  const runner = isPooledClient ? client : await defaultPool.connect();
  const manageTx = !isPooledClient;
  if (manageTx) await runner.query("BEGIN");
  try {
    const platformId = await ensurePlatformUser(runner);
    const delta = normalizeAmount(amount);
    await runner.query(
      `UPDATE users
         SET wallet_balance_clp = wallet_balance_clp + $1,
             updated_at = now()
       WHERE id=$2`,
      [delta, platformId]
    );
    await runner.query(
      `INSERT INTO wallet_transactions (user_id, type, amount_clp, reference, note)
       VALUES ($1,$2,$3,$4,$5)`,
      [platformId, type, delta, reference, note]
    );
    if (manageTx) await runner.query("COMMIT");
    if (!isPooledClient) runner.release();
    return platformId;
  } catch (err) {
    if (manageTx) {
      try { await runner.query("ROLLBACK"); } catch {}
    }
    if (!isPooledClient) runner.release();
    throw err;
  }
}

export async function creditPlatform({
  client = defaultPool,
  amount,
  type = "PLATFORM_CREDIT",
  reference = null,
  note = null,
}) {
  return adjustPlatformBalance({ client, amount: Math.abs(normalizeAmount(amount)), type, reference, note });
}

export async function debitPlatform({
  client = defaultPool,
  amount,
  type = "PLATFORM_DEBIT",
  reference = null,
  note = null,
}) {
  return adjustPlatformBalance({ client, amount: -Math.abs(normalizeAmount(amount)), type, reference, note });
}

export default {
  getPlatformUserId,
  creditPlatform,
  debitPlatform,
};
