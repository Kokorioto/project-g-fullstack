import pkg from "pg";
import dotenv from "dotenv";
dotenv.config();

const { Pool } = pkg;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.NODE_ENV === "production" ? { rejectUnauthorized: false } : false,
});

const connectDB = async () => {
  try {
    const client = await pool.connect();
    console.log("🟢 Conectado a PostgreSQL");
    client.release();
  } catch (err) {
    console.error("🔴 Error al conectar a PostgreSQL:", err);
    process.exit(1);
  }
};

export { pool };
export default connectDB;
