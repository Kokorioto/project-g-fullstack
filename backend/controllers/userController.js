import bcrypt from "bcrypt";
import dotenv from "dotenv";
import { pool } from "../config/db.js";
import jwt from "../utils/jwt.js";

dotenv.config();

// Registrar nuevo usuario
export const registerUser = async (req, res) => {
  const { nombre, email, password } = req.body;

  if (!nombre || !email || !password) {
    return res.status(400).json({ message: "Faltan campos obligatorios" });
  }

  // Política de contraseña: >=10 caracteres, letras, números y símbolo
  const strongPwd = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,}$/;
  if (!strongPwd.test(password)) {
    return res.status(400).json({
      message: "La contraseña no cumple la política mínima (>=10, letras, números y símbolo)",
    });
  }

  try {
    const existing = await pool.query("SELECT 1 FROM users WHERE email = $1", [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: "Este correo ya está registrado" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Generar username único basado en nombre o email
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
       RETURNING id, nombre, email, username, role, is_verified, status, is_superadmin, created_at`,
      [nombre, email, hashedPassword, username]
    );

    const user = result.rows[0];
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, isSuperadmin: user.is_superadmin },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.status(201).json({
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        username: user.username,
        role: user.role,
        status: user.status,
        is_verified: user.is_verified,
        isSuperadmin: user.is_superadmin,
        created_at: user.created_at,
      },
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

// Iniciar sesión
export const loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const result = await pool.query(
      "SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, password_hash FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(401).json({ message: "Credenciales inválidas" });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ message: "Credenciales inválidas" });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, isSuperadmin: user.is_superadmin },
      process.env.JWT_SECRET,
      { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
    );

    res.json({
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
        username: user.username,
        role: user.role,
        status: user.status,
        is_verified: user.is_verified,
        isSuperadmin: user.is_superadmin,
      },
      token,
    });
  } catch (err) {
    console.error("Error al iniciar sesión:", err);
    res.status(500).json({ message: "Error del servidor" });
  }
};

// Perfil del usuario autenticado
export const getMe = async (req, res) => {
  const { id } = req.user || {};
  if (!id) return res.status(401).json({ message: "No autenticado" });
  try {
    const { rows } = await pool.query(
      `SELECT id, nombre, email, username, role, status, is_verified, is_superadmin, created_at
       FROM users WHERE id = $1`,
      [id]
    );
    if (rows.length === 0) return res.status(404).json({ message: "Usuario no encontrado" });
    const u = rows[0];
    return res.json({
      id: u.id,
      nombre: u.nombre,
      email: u.email,
      username: u.username,
      role: u.role,
      status: u.status,
      is_verified: u.is_verified,
      isVerified: u.is_verified,
      isSuperadmin: u.is_superadmin,
      created_at: u.created_at,
    });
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
    console.error("Error en estado de verificación", e);
    return res.status(500).json({ message: "No se pudo obtener verificación" });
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
    console.error("Error solicitando verificación", e);
    return res.status(500).json({ message: "No se pudo solicitar verificación" });
  }
};
