import pkg from "pg";
import dotenv from "dotenv";
dotenv.config();

const { Pool } = pkg;

const shouldUseSSL = () => {
  const env = (process.env.DB_SSL || "").toLowerCase();
  if (env === "true" || env === "1" || env === "require") return true;
  if (env === "false" || env === "0" || env === "disable") return false;
  return process.env.NODE_ENV === "production";
};

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: shouldUseSSL() ? { rejectUnauthorized: false } : false,
});

const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log("Conectado a PostgreSQL");
    client.release();
  } catch (err) {
    console.error("Error al conectar a PostgreSQL:", err?.message || err);
    process.exit(1);
  }
};

export { pool };
export default connectDB;

