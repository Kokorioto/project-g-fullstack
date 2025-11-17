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

const buildSearchPath = () => {
  const raw = process.env.DB_SEARCH_PATH || process.env.DB_SCHEMA || "";
  const defaults = raw ? raw.split(",") : ["public", "\"Tablas\""];
  const sanitised = defaults
    .map((schema) => schema.trim())
    .filter(Boolean)
    .map((schema) => {
      const withoutQuotes = schema.replace(/^"(.*)"$/, "$1");
      const simple = /^[a-z_][a-z0-9_]*$/i.test(withoutQuotes);
      if (simple && withoutQuotes === withoutQuotes.toLowerCase()) {
        return withoutQuotes;
      }
      return `"${withoutQuotes.replace(/"/g, '""')}"`;
    });
  return Array.from(new Set(sanitised)).join(", ");
};

const searchPath = buildSearchPath();

pool.on("connect", (client) => {
  if (!searchPath) return;
  client
    .query(`SET search_path TO ${searchPath}`)
    .catch((err) =>
      console.warn("No se pudo establecer search_path:", err?.message || err)
    );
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

