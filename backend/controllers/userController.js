import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { pool } from "../config/db.js";
import jwt from "../utils/jwt.js";
import { ONLINE_WINDOW_MINUTES } from "../middlewares/updateLastSeen.js";

dotenv.config();

// Fallback de auditoría para evitar ReferenceError si no hay logAudit global disponible
const logAudit =
  typeof globalThis.logAudit === "function"
    ? (...args) => {
        try {
          return globalThis.logAudit(...args);
        } catch {
          return undefined;
        }
      }
    : (...args) => {
        try {
          console.log("[AUDIT]", ...args);
        } catch {
          /* no-op */
        }
      };

const ONLINE_WINDOW_MS = ONLINE_WINDOW_MINUTES * 60 * 1000;

// Calcula si last_seen_at está dentro de la ventana definida como "en línea"
const isOnlineFromLastSeen = (lastSeenAt) => {
  if (!lastSeenAt) return false;
  const ts = new Date(lastSeenAt).getTime();
  if (Number.isNaN(ts)) return false;
  return ts >= Date.now() - ONLINE_WINDOW_MS;
};

const formatUserPayload = (user) => ({
  id: user.id,
  nombre: user.nombre,
  email: user.email,
  username: user.username,
  role: user.role,
  status: user.status,
  is_verified: user.is_verified,
  isVerified: user.is_verified,
  isSuperadmin: user.is_superadmin,
  created_at: user.created_at,
  wallet_balance_clp: Number(user.wallet_balance_clp || 0),
  balance_clp: Number(user.wallet_balance_clp || 0),
  walletBalance: Number(user.wallet_balance_clp || 0),
  premium_plan: user.premium_plan || "free",
  premium_since: user.premium_since,
  premium_until: user.premium_until,
  kyc_status: user.kyc_status || "not_submitted",
});

async function getWalletAndLockedForUser(userId) {
  const { rows } = await pool.query(
    `
    SELECT
      COALESCE(u.wallet_balance_clp, 0) AS wallet_balance_clp,
      COALESCE((
        SELECT SUM(pr.amount_clp)
        FROM payout_requests pr
        WHERE pr.user_id = u.id
          AND pr.status IN ('pending', 'in_review')
      ), 0) AS locked_for_payout_clp
    FROM users u
    WHERE u.id = $1
    `,
    [userId]
  );

  const row = rows[0] || { wallet_balance_clp: 0, locked_for_payout_clp: 0 };
  const walletBalance = Number(row.wallet_balance_clp || 0);
  const lockedForPayout = Number(row.locked_for_payout_clp || 0);
  const withdrawable = Math.max(walletBalance - lockedForPayout, 0);

  return {
    walletBalance,
    lockedForPayout,
    withdrawable,
  };
}

// Registrar nuevo usuario
export const registerUser = async (req, res) => {
  const { nombre, email, password, passwordConfirmation, acceptedTerms } = req.body;
  const normalizedEmail = (email || "").trim().toLowerCase();

  if (!nombre || !normalizedEmail || !password || passwordConfirmation === undefined) {
    return res.status(400).json({ message: "Faltan campos obligatorios" });
  }

  // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
  const strongPwd = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,12}$/;
  if (!strongPwd.test(password)) {
    return res.status(400).json({
      message: "La contrasena debe tener entre 6 y 12 caracteres, e incluir letras, numeros y un simbolo",
    });
  }
  // FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES
  // INICIO CAMBIO CONFIRMAR CONTRASENA
  if (password !== passwordConfirmation) {
    return res.status(400).json({ message: "Las contrasenas no coinciden" });
  }
  // FIN CAMBIO CONFIRMAR CONTRASENA

  // INICIO CAMBIO TERMINOS Y CONDICIONES
  const termsAccepted = acceptedTerms === true || acceptedTerms === "true";
  if (!termsAccepted) {
    return res.status(400).json({ message: "Debes aceptar los terminos y condiciones" });
  }
  // FIN CAMBIO TERMINOS Y CONDICIONES

  try {
    const existing = await pool.query("SELECT 1 FROM users WHERE email = $1", [normalizedEmail]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: "Este correo ya esta registrado" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Generar username unico basado en nombre o email
    let base = (nombre || email.split("@")[0])
      .toString()
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .slice(0, 24) || email.split("@")[0];
    if (!base) base = `user_${Math.random().toString(36).slice(2, 6)}`;

    let username = base;
    for (let i = 0; i < 5; i += 1) {
      const { rows } = await pool.query("SELECT 1 FROM users WHERE username = $1", [username]);
      if (rows.length === 0) break;
      username = `${base}_${Math.random().toString(36).slice(2, 5)}`;
    }

    const result = await pool.query(
      `INSERT INTO users (nombre, email, password_hash, username)
       VALUES ($1, $2, $3, $4)
       RETURNING id, nombre, email, username, role, is_verified, status, is_superadmin, created_at,
                 wallet_balance_clp, premium_plan, premium_since, premium_until`,
      [nombre, normalizedEmail, hashedPassword, username]
    );

    const user = result.rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, isSuperadmin: user.is_superadmin },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.status(201).json({
      user: formatUserPayload(user),
      token,
    });
  } catch (err) {
    console.error("Error al registrar:", err);
    if (err?.code === '23505') {
      return res.status(409).json({ message: "Usuario ya existe" });
    }
    res.status(500).json({ message: "Error del servidor" });
  }
};

// Iniciar sesion
export const loginUser = async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = (email || "").trim().toLowerCase();

  // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
  if (!password || password.length < 6 || password.length > 12) {
    return res.status(400).json({
      message: "La contrasena debe tener entre 6 y 12 caracteres",
    });
  }
  // FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES

  try {
    const result = await pool.query(
      `SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, password_hash,
              wallet_balance_clp, premium_plan, premium_since, premium_until
       FROM users WHERE email = $1`,
      [normalizedEmail]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: "El usuario no existe" });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ message: "Contraseña incorrecta" });
    }

    // Refrescamos la presencia al iniciar sesión para marcar al usuario como conectado
    try {
      await pool.query("UPDATE users SET last_seen_at = now() WHERE id = $1", [user.id]);
    } catch (err) {
      console.warn("No se pudo actualizar last_seen_at en login", err?.message || err);
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, isSuperadmin: user.is_superadmin },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.json({
      user: formatUserPayload(user),
      token,
    });
  } catch (err) {
    console.error("Error al iniciar sesion:", err);
    res.status(500).json({ message: "Error del servidor" });
  }
};

// Perfil del usuario autenticado
export const getMe = async (req, res) => {
  const { id } = req.user || {};
  if (!id) return res.status(401).json({ message: "No autenticado" });
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, created_at,
              wallet_balance_clp, premium_plan, premium_since, premium_until, kyc_status
       FROM users WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const u = rows[0];
    return res.json(formatUserPayload(u));
  } catch (e) {
    console.error("Error obteniendo perfil", e);
    return res.status(500).json({ message: "No se pudo obtener el perfil" });
  }
};

export const getMyVerificationStatus = async (req, res) => {
  const { id } = req.user || {};
  if (!id) return res.status(401).json({ message: "No autenticado" });
  try {
    const { rows: users } = await pool.query("SELECT is_verified FROM users WHERE id = $1", [id]);
    if (users.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const { rows: requests } = await pool.query(
      `SELECT id, status, created_at FROM verification_requests WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [id]
    );
    return res.json({ isVerified: users[0].is_verified, lastRequest: requests[0] || null });
  } catch (e) {
    console.error("Error en estado de verificacion", e);
    return res.status(500).json({ message: "No se pudo obtener verificacion" });
  }
};

export const requestVerification = async (req, res) => {
  const { id } = req.user || {};
  if (!id) return res.status(401).json({ message: "No autenticado" });
  const payload = req.body || {};
  try {
    const { rows: existing } = await pool.query(
      `SELECT id FROM verification_requests WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
      [id]
    );
    if (existing.length > 0) return res.status(409).json({ message: "Ya tienes una solicitud pendiente" });
    const { rows } = await pool.query(
      `INSERT INTO verification_requests (user_id, payload) VALUES ($1, $2) RETURNING id, status, created_at`,
      [id, payload]
    );
    return res.status(201).json(rows[0]);
  } catch (e) {
    console.error("Error solicitando verificacion", e);
    return res.status(500).json({ message: "No se pudo solicitar verificacion" });
  }
};

export const getPublicProfile = async (req, res) => {
  const { id } = req.params || {};
  if (!id) return res.status(400).json({ message: "usuario requerido" });
  try {
    const { rows: users } = await pool.query(
      "SELECT id, nombre, username, created_at FROM users WHERE id=$1",
      [id]
    );
    if (users.length === 0) {
      return res.status(404).json({ message: "Usuario no encontrado" });
    }
    const user = users[0];
    const { rows: statsRows } = await pool.query(
      `SELECT
         COUNT(*) FILTER (WHERE seller_id=$1 AND status IN ('RELEASED','CONFIRMED_BY_BUYER'))::int AS total_sales,
         COUNT(*) FILTER (WHERE buyer_id=$1 AND status IN ('RELEASED','CONFIRMED_BY_BUYER'))::int AS total_purchases,
         COUNT(*) FILTER (WHERE seller_id=$1)::int AS listings_created
       FROM orders`,
      [id]
    );
    const statsRow = statsRows[0] || {};
    const { rows: ratingRows } = await pool.query(
      `SELECT COALESCE(AVG(score),0)::numeric(10,2) AS avg_rating,
              COUNT(*)::int AS rating_count
       FROM ratings
       WHERE ratee_id=$1`,
      [id]
    );
    const ratingInfo = ratingRows[0] || { avg_rating: 0, rating_count: 0 };
    const { rows: reviews } = await pool.query(
      `SELECT r.score,
              r.comment,
              r.created_at,
              r.order_id,
              COALESCE(u.nombre,u.username,u.email) AS reviewer_name
       FROM ratings r
       LEFT JOIN users u ON u.id = r.rater_id
       WHERE r.ratee_id=$1
       ORDER BY r.created_at DESC
       LIMIT 20`,
      [id]
    );
    const { rows: listings } = await pool.query(
      `SELECT id, title, price_clp, COALESCE(category, 'General') AS category,
              COALESCE(thumbnail_url, image_url, '') AS image_url,
              created_at
       FROM listings
       WHERE seller_id=$1 AND is_active = TRUE
       ORDER BY created_at DESC
       LIMIT 12`,
      [id]
    );
    return res.json({
      user,
      stats: {
        total_sales: statsRow.total_sales || 0,
        total_purchases: statsRow.total_purchases || 0,
        avg_rating: Number(ratingInfo.avg_rating || 0),
        rating_count: ratingInfo.rating_count || 0,
      },
      listings,
      reviews,
    });
  } catch (err) {
    console.error("Error al cargar perfil publico", err);
    return res.status(500).json({ message: "No se pudo cargar el perfil" });
  }
};

// Presencia individual: devuelve online/offline y última conexión relativa
export const getUserPresence = async (req, res) => {
  const userId = (req.params?.id || "").trim();
  if (!userId) return res.status(400).json({ message: "usuario requerido" });
  try {
    const { rows } = await pool.query(
      "SELECT id AS user_id, last_seen_at FROM users WHERE id::text = $1",
      [userId]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const info = rows[0];
    return res.json({
      userId: info.user_id,
      isOnline: isOnlineFromLastSeen(info.last_seen_at),
      lastSeenAt: info.last_seen_at,
    });
  } catch (err) {
    console.error("Error obteniendo presencia", err);
    return res.status(500).json({ message: "No se pudo obtener presencia" });
  }
};

// Presencia para múltiples usuarios (optimiza listas masivas)
export const getUsersPresence = async (req, res) => {
  const rawIds = req.query?.ids || "";
  const ids = String(rawIds)
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  const uniqueIds = Array.from(new Set(ids)).slice(0, 50); // cap para evitar cargas excesivas
  if (uniqueIds.length === 0) {
    return res.status(400).json({ message: "Debes enviar ids separados por coma" });
  }
  try {
    const { rows } = await pool.query(
      "SELECT id AS user_id, last_seen_at FROM users WHERE id::text = ANY($1)",
      [uniqueIds]
    );
    const rowsById = new Map(rows.map((row) => [String(row.user_id), row]));
    const payload = uniqueIds.map((id) => {
      const info = rowsById.get(String(id));
      return {
        userId: id,
        isOnline: info ? isOnlineFromLastSeen(info.last_seen_at) : false,
        lastSeenAt: info ? info.last_seen_at : null,
      };
    });
    return res.json(payload);
  } catch (err) {
    console.error("Error obteniendo presencia masiva", err);
    return res.status(500).json({ message: "No se pudo obtener presencia" });
  }
};

export const getFinancialProfile = async (req, res) => {
  const userId = req.user.id;
  try {
    const { rows: users } = await pool.query(
      `SELECT nombre, phone, address_line, city, country,
              bank_account_holder, bank_account_number, bank_name, bank_rut, kyc_status,
              wallet_balance_clp, premium_plan, premium_until
       FROM users WHERE id=$1`,
      [userId]
    );
    if (users.length === 0) return res.status(404).json({ message: 'Usuario no encontrado' });
    const profile = users[0];
    const { walletBalance, lockedForPayout, withdrawable } = await getWalletAndLockedForUser(userId);
    const { rows: balanceRows } = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status='RELEASED' THEN COALESCE(seller_net_amount, seller_amount, price_base, round(unit_price_clp * quantity)) ELSE 0 END),0) AS released_total,
         COALESCE(SUM(CASE WHEN status='CONFIRMED_BY_BUYER' THEN COALESCE(seller_net_amount, seller_amount, price_base, round(unit_price_clp * quantity)) ELSE 0 END),0) AS awaiting_release
       FROM orders WHERE seller_id=$1`,
      [userId]
    );
    const { rows: payoutRows } = await pool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN status IN ('pending','in_review') THEN amount_clp ELSE 0 END),0) AS locked_total,
         COALESCE(SUM(CASE WHEN status='paid' THEN amount_clp ELSE 0 END),0) AS paid_total
       FROM payout_requests WHERE user_id=$1`,
      [userId]
    );
    const released = Number(balanceRows[0]?.released_total || 0);
    const awaiting = Number(balanceRows[0]?.awaiting_release || 0);
    const locked = Number(payoutRows[0]?.locked_total || 0);
    const withdrawn = Number(payoutRows[0]?.paid_total || 0);
    const available = withdrawable;
    profile.wallet_balance_clp = walletBalance;
    profile.locked_for_payout_clp = lockedForPayout;
    profile.withdrawable_balance_clp = withdrawable;
    profile.available = available;
    return res.json({
      profile,
      balances: {
        released,
        awaiting_release: awaiting,
        locked,
        withdrawn,
        available,
        currency: 'CLP',
        wallet_balance_clp: walletBalance,
        locked_for_payout_clp: lockedForPayout,
        withdrawable_balance_clp: withdrawable,
      },
      wallet: {
        balance_clp: Number(profile.wallet_balance_clp || 0),
        premium_plan: profile.premium_plan || 'free',
        premium_until: profile.premium_until,
      },
    });
  } catch (err) {
    console.error('Error obteniendo finanzas', err);
    return res.status(500).json({ message: 'No se pudo obtener la informacion financiera' });
  }
};

export const updateFinancialProfile = async (req, res) => {
  const userId = req.user.id;
  const {
    phone,
    address_line,
    city,
    country,
    bank_account_holder,
    bank_account_number,
    bank_name,
    bank_rut,
  } = req.body || {};
  try {
    const { rows: current } = await pool.query('SELECT nombre, kyc_status FROM users WHERE id=$1', [userId]);
    if (current.length === 0) return res.status(404).json({ message: 'Usuario no encontrado' });
    if (bank_account_holder) {
      const ref = (current[0].nombre || '').trim().toLowerCase();
      if (ref && ref !== String(bank_account_holder).trim().toLowerCase()) {
        return res.status(422).json({ message: 'El titular debe coincidir con tu nombre' });
      }
    }
    const sets = [];
    const values = [];
    let i = 1;
    const assign = (field, value) => {
      if (value !== undefined) {
        sets.push(`${field} = $${i}`);
        values.push(value === null ? null : String(value).trim());
        i += 1;
      }
    };
    assign('phone', phone);
    assign('address_line', address_line);
    assign('city', city);
    assign('country', country);
    assign('bank_account_holder', bank_account_holder);
    assign('bank_account_number', bank_account_number);
    assign('bank_name', bank_name);
    assign('bank_rut', bank_rut);
    if (sets.length === 0) return res.status(400).json({ message: 'Sin cambios' });
    let kycStatus = current[0].kyc_status || 'not_submitted';
    if (kycStatus !== 'approved') {
      kycStatus = 'pending_review';
    }
    sets.push(`kyc_status = $${i}`);
    values.push(kycStatus);
    i += 1;
    await pool.query(`UPDATE users SET ${sets.join(', ')}, updated_at=now() WHERE id=$${i}`, [...values, userId]);
    return getFinancialProfile(req, res);
  } catch (err) {
    console.error('Error actualizando perfil financiero', err);
    return res.status(500).json({ message: 'No se pudo actualizar los datos financieros' });
  }
};

export const listMyPayoutRequests = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, amount_clp, status, bank_name, bank_account_number, created_at, reviewed_at, notes
       FROM payout_requests WHERE user_id=$1 ORDER BY created_at DESC LIMIT 50`,
      [req.user.id]
    );
    return res.json(rows);
  } catch (err) {
    console.error('Error listando retiros', err);
    return res.status(500).json({ message: 'No se pudo obtener el historial de retiros' });
  }
};

export const requestPayout = async (req, res) => {
  const userId = req.user.id;
  const rawAmount = req.body?.amount_clp;
  const amount = Number(rawAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: "El monto debe ser mayor a 0." });
  }
  try {
    const { rows: users } = await pool.query(
      `SELECT nombre, phone, address_line, city, country,
              bank_account_holder, bank_account_number, bank_name, bank_rut, kyc_status
       FROM users WHERE id=$1`,
      [userId]
    );
    if (users.length === 0) return res.status(404).json({ message: 'Usuario no encontrado' });
    const profile = users[0];
    const required = [profile.phone, profile.address_line, profile.city, profile.country, profile.bank_account_holder, profile.bank_account_number, profile.bank_name, profile.bank_rut];
    if (required.some((val) => !val || String(val).trim() === '')) {
      return res.status(422).json({ message: 'Completa todos tus datos antes de retirar' });
    }
    if (profile.kyc_status !== "approved") {
      return res.status(409).json({
        message: "Debes tener KYC aprobado para solicitar retiros.",
      });
    }

    const { walletBalance, lockedForPayout, withdrawable } = await getWalletAndLockedForUser(userId);

    if (amount > withdrawable) {
      return res.status(409).json({
        message: "No tienes saldo suficiente para este retiro.",
      });
    }

    const {
      bank_name,
      bank_account_number,
      bank_account_holder,
      bank_rut,
    } = profile;

    const { rows } = await pool.query(
      `INSERT INTO payout_requests (user_id, amount_clp, bank_account_holder, bank_rut, bank_name, bank_account_number, status)
       VALUES ($1,$2,$3,$4,$5,$6,'pending') RETURNING *`,
      [userId, amount, bank_account_holder, bank_rut, bank_name, bank_account_number]
    );

    logAudit("USER_PAYOUT_REQUEST_CREATED", {
      user_id: userId,
      amount_clp: amount,
      payout_id: rows[0]?.id,
    });

    const balancesAfter = await getWalletAndLockedForUser(userId);

    return res.status(201).json({
      payout: rows[0],
      balances: {
        wallet_balance_clp: balancesAfter.walletBalance,
        locked_for_payout_clp: balancesAfter.lockedForPayout,
        withdrawable_balance_clp: balancesAfter.withdrawable,
      },
    });
  } catch (err) {
    console.error('Error creando retiro', err);
    return res.status(500).json({ message: 'No se pudo solicitar el retiro' });
  }
};


