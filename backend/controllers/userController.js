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

  try {
    const existing = await pool.query("SELECT 1 FROM users WHERE email = $1", [email]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ message: "Este correo ya está registrado" });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    // Derivar username si no existe en el esquema del request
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

    // Insert alineado al esquema de schema.sql (password_hash, username)
    const result = await pool.query(
      "INSERT INTO users (nombre, email, password_hash, username) VALUES ($1, $2, $3, $4) RETURNING id, nombre, email",
      [nombre, email, hashedPassword, username]
    );

    const user = result.rows[0];
    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    res.status(201).json({ user, token });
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
      "SELECT id, nombre, email, password_hash FROM users WHERE email = $1",
      [email]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: "Correo no encontrado" });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);

    if (!isMatch) {
      return res.status(401).json({ message: "Contraseña incorrecta" });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, {
      expiresIn: process.env.JWT_EXPIRES_IN || "7d",
    });

    res.json({
      user: {
        id: user.id,
        nombre: user.nombre,
        email: user.email,
      },
      token,
    });
  } catch (err) {
    console.error("Error al iniciar sesión:", err);
    res.status(500).json({ message: "Error del servidor" });
  }
};
