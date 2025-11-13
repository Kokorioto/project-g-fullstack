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
    user.role = rows[0].role;
    user.status = rows[0].status;
    user.isSuperadmin = rows[0].is_superadmin;
    if (user.status && user.status !== "active") {
      return res.status(403).json({ message: "Cuenta no activa" });
    }
    req.user = user;
    return next();
  } catch (err) {
    return res.status(403).json({ message: "Token inválido o expirado" });
  }
};
