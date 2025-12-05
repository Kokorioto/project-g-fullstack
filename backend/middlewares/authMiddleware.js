import dotenv from "dotenv";
import jwt from "../utils/jwt.js";
import { pool } from "../config/db.js";

dotenv.config();

export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Token no proporcionado" });
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = { ...decoded };
    const { rows } = await pool.query(
      "SELECT id, role, status, is_superadmin FROM users WHERE id = $1",
      [decoded.id]
    );
    if (rows.length === 0) {
      return res.status(401).json({ message: "Credenciales inválidas" });
    }
    const dbStatus = rows[0].status || "active";
    const normalizedStatus = String(dbStatus).trim().toLowerCase() || "active";
    const blockedStatuses = ["inactive", "suspended", "banned", "blocked", "disabled"];
    user.role = rows[0].role;
    user.status = dbStatus;
    user.isSuperadmin = rows[0].is_superadmin;
    if (normalizedStatus && blockedStatuses.includes(normalizedStatus)) {
      return res.status(403).json({ message: "Cuenta no activa" });
    }
    req.user = user;
    return next();
  } catch (err) {
    return res.status(403).json({ message: "Token inválido o expirado" });
  }
};

// INICIO CAMBIO CHAT SUBASTA (AUTH OPCIONAL LECTURA)
export const optionalAuth = async (req, _res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    req.user = null;
    return next();
  }
  const token = authHeader.split(" ")[1];
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await pool.query(
      "SELECT id, role, status, is_superadmin, nombre, username, email FROM users WHERE id = $1",
      [decoded.id]
    );
    if (rows.length === 0) {
      req.user = null;
      return next();
    }
    const dbUser = rows[0];
    const normalizedStatus = String(dbUser.status || "active").trim().toLowerCase();
    const blockedStatuses = ["inactive", "suspended", "banned", "blocked", "disabled"];
    if (normalizedStatus && blockedStatuses.includes(normalizedStatus)) {
      req.user = null;
      return next();
    }
    req.user = {
      ...decoded,
      role: dbUser.role,
      status: dbUser.status,
      isSuperadmin: dbUser.is_superadmin,
      nombre: dbUser.nombre,
      username: dbUser.username,
      email: dbUser.email,
    };
  } catch {
    req.user = null;
  }
  return next();
};
// FIN CAMBIO CHAT SUBASTA (AUTH OPCIONAL LECTURA)
