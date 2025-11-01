import dotenv from "dotenv";
import jwt from "../utils/jwt.js";\nimport { pool } from "../config/db.js";
dotenv.config();

export const verifyToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ message: "Token no proporcionado" });
  }

  const token = authHeader.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);\n    let user = { ...decoded };\n\n    {\n      const { rows } = await pool.query("SELECT id, role, status, is_superadmin FROM users WHERE id = $1", [decoded.id]);\n      if (rows.length === 0) {\n        return res.status(401).json({ message: "Credenciales inválidas" });\n      }\n      user.role = rows[0].role;\n      user.status = rows[0].status;\n      user.isSuperadmin = rows[0].is_superadmin;\n    } = await pool.query("SELECT id, role, status, is_superadmin FROM users WHERE id = $1", [decoded.id]);\n      if (rows.length === 0) {\n        return res.status(401).json({ message: "Credenciales inválidas" });\n      }\n      user.role = rows[0].role;\n      user.status = rows[0].status;\n      user.isSuperadmin = rows[0].is_superadmin;\n    }\n\n    if (user.status && user.status !== "active") {\n      return res.status(403).json({ message: "Cuenta no activa" });\n    }\n\n    req.user = user;\n    next();\n  } catch (err) {
    return res.status(403).json({ message: "Token invÃ¡lido o expirado" });
  }
};


