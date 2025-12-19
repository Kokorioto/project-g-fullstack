import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import connectDB, { pool } from "./config/db.js";
import { withRequestId, errorHandler } from "./middleware/errorHandler.js";
import requestLogger from "./middlewares/requestLogger.js";

import productRoutes from "./routes/products.js";
import userRoutes from "./routes/users.js";
import orderRoutes from "./routes/orders.js";
import adminRoutes from "./routes/admin.js";
import paymentsRouter from "./routes/payments.js";
import chatRouter from "./routes/chat.js";
import disputeRoutes from "./routes/disputes.js";
import buyOrderRoutes from "./routes/buyOrders.js";
import auctionRoutes from "./routes/auctions.js";
import walletRoutes from "./routes/wallet.js";
import planRoutes from "./routes/plans.js";
import supportRoutes from "./routes/support.js";
import path from "path";
import notificationsRouter from "./routes/notifications.js";
import { initWs } from "./services/ws.js";
import { startPaymentCleanup } from "./services/paymentCleanup.js";
import { isS3Enabled, getObject } from "./services/s3Service.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;

// Conectar a la base de datos
connectDB();

// DevTools de Chrome solicita recursos en /.well-known; si 404, finalhandler envía CSP "default-src 'none'"
// que genera un warning en consola. Respondemos 204 para evitar el ruido sin tocar el resto del pipeline.
app.use("/.well-known", (_req, res) => {
  res.status(204).end();
});

async function ensureSuperAdmin() {
  const adminEmail = (process.env.BOOTSTRAP_ADMIN_EMAIL || "soporte.projectg@gmail.com").trim().toLowerCase();
  const adminName = (process.env.BOOTSTRAP_ADMIN_NAME || "AdminPG").trim();
  const adminPassword = (process.env.BOOTSTRAP_ADMIN_PASSWORD || "").trim();
  if (!adminPassword) {
    console.warn("Bootstrap superadmin omitido: BOOTSTRAP_ADMIN_PASSWORD no definido");
    return;
  }
  const usernameBase =
    adminName.replace(/[^a-zA-Z0-9]/g, "").toLowerCase().slice(0, 16) ||
    adminEmail.split("@")[0];
  const bcrypt = await import("bcrypt");
  const hash = await bcrypt.default.hash(adminPassword, 10);

  const { rows } = await pool.query("SELECT id FROM users WHERE lower(email) = lower($1) LIMIT 1", [
    adminEmail,
  ]);
  if (rows.length) {
    await pool.query(
      `UPDATE users
         SET email = $1,
             nombre = $2,
             username = COALESCE(NULLIF(username, ''), $3),
             role = 'admin',
             is_verified = TRUE,
             status = 'active',
             is_superadmin = TRUE,
             password_hash = $4
       WHERE id = $5`,
      [adminEmail, adminName, usernameBase, hash, rows[0].id]
    );
    console.log("Bootstrap: superadmin actualizado");
  } else {
    await pool.query(
      `INSERT INTO users (email, password_hash, username, nombre, role, is_verified, status, is_superadmin)
       VALUES ($1, $2, $3, $4, 'admin', TRUE, 'active', TRUE)`,
      [adminEmail, hash, usernameBase, adminName]
    );
    console.log("Bootstrap: superadmin creado");
  }
}

async function ensureOrderEnumValues() {
  const sql = `
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname='order_status') THEN
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CREATED';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAYMENT_PENDING';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAID_HELD';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERY_IN_PROGRESS';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERED_BY_SELLER';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CONFIRMED_BY_BUYER';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'RELEASED';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DISPUTED';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'REFUNDED';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CANCELLED';
      ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'FAILED';
    END IF;
  END $$;
  `;
  try {
    await pool.query(sql);
  } catch (e) {
    console.warn("No se pudieron parchear order_status:", e?.message || e);
  }
}

async function ensurePaymentStatusValues() {
  const sql = `
  DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM pg_type WHERE typname='payment_status') THEN
      ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'INIT';
      ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'AUTHORIZED';
      ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'COMMITTED';
      ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'FAILED';
      ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'REVERSED';
    END IF;
  END $$;
  `;
  try {
    await pool.query(sql);
  } catch (e) {
    console.warn("No se pudieron parchear payment_status:", e?.message || e);
  }
}

// Middleware
const defaultOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];
const rawOrigins = process.env.CORS_ALLOWED_ORIGINS || process.env.CORS_ORIGIN || "";
const extraFrontend = process.env.FRONTEND_BASE_URL || process.env.FRONTEND_URL || "";
const allowedOrigins = Array.from(
  new Set(
    (rawOrigins ? rawOrigins.split(",") : defaultOrigins)
      .concat(extraFrontend ? [extraFrontend] : [])
      .map((origin) => origin.trim())
      .filter(Boolean)
  )
);

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origen no permitido por CORS"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
  credentials: true,
};

app.use(cors(corsOptions));
app.options(/.*/, cors(corsOptions));

// Helmet + CSP (desarrollo permite Vite y websockets)
const isProd = process.env.NODE_ENV === "production";
const connectSources = new Set(["'self'"]);
allowedOrigins.forEach((origin) => {
  connectSources.add(origin);
  try {
    const parsed = new URL(origin);
    const wsScheme = parsed.protocol === "https:" ? "wss:" : "ws:";
    connectSources.add(`${wsScheme}//${parsed.host}`);
  } catch {
    // ignorar origenes invalidos
  }
});
connectSources.add("ws://localhost:5173");
connectSources.add("ws://127.0.0.1:5173");

const cspDirectives = {
  defaultSrc: ["'self'"],
  scriptSrc: ["'self'", "'unsafe-inline'"],
  styleSrc: ["'self'", "'unsafe-inline'"],
  imgSrc: ["'self'", "data:", "blob:", "https://source.unsplash.com", "https://images.unsplash.com", "https://picsum.photos"],
  connectSrc: Array.from(connectSources),
  frameAncestors: ["'none'"],
};
app.use(
  helmet({
    contentSecurityPolicy: isProd ? { useDefaults: true, directives: cspDirectives } : false,
    frameguard: { action: "deny" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    noSniff: true,
    // Para permitir cargar imágenes desde otro origen (5173 -> 3001)
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

// Aceptar hasta ~6MB para KYC base64 sin exceder límites
app.use(express.json({ limit: "6mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);
// Request-ID para trazabilidad
app.use(withRequestId);

// Rutas
app.use("/api/products", productRoutes);
app.use("/api/users", userRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/payments", paymentsRouter);
app.use("/api/notifications", notificationsRouter);
app.use("/api", chatRouter);
app.use("/api/disputes", disputeRoutes);
app.use("/api/buy-orders", buyOrderRoutes);
app.use("/api/auctions", auctionRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/plans", planRoutes);
app.use("/api/support", supportRoutes);

// Serve uploads (evidences)
import fs from "fs";
const uploadsDir = path.resolve(process.cwd(), "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
const setUploadsHeaders = (req, res) => {
  try {
    res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    const origin = req.headers.origin;
    const allowOrigin = origin && allowedOrigins.includes(origin) ? origin : allowedOrigins[0] || "*";
    res.setHeader("Access-Control-Allow-Origin", allowOrigin);
  } catch {}
};
// Forzar cabeceras para permitir carga cross-origin de imágenes (5173 -> 3001)
app.use(
  "/uploads",
  (req, res, next) => {
    setUploadsHeaders(req, res);
    next();
  },
  express.static(uploadsDir, { maxAge: "1y", immutable: true })
);

// Fallback: servir desde S3 si no existe local (soporta Range)
app.get(/^\/uploads\/.+/, async (req, res) => { 
  if (!isS3Enabled()) return res.status(404).end();
  const key = req.path.replace(/^\/+/, "");
  try {
    const rawRange = req.headers.range;
    const rangeHeader =
      typeof rawRange === "string" && /^bytes=\d*-\d*$/i.test(rawRange.trim())
        ? rawRange.trim()
        : null;
    const { stream, contentType, contentLength, contentRange, acceptRanges } = await getObject({
      key,
      range: rangeHeader,
    });
    setUploadsHeaders(req, res);
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    if (contentType) res.setHeader("Content-Type", contentType);
    if (acceptRanges) res.setHeader("Accept-Ranges", acceptRanges);
    if (rangeHeader && contentRange) {
      res.status(206);
      res.setHeader("Content-Range", contentRange);
    } else {
      res.status(200);
    }
    if (contentLength !== null && contentLength !== undefined) {
      res.setHeader("Content-Length", contentLength);
    }
    if (stream && typeof stream.pipe === "function") {
      stream.pipe(res);
    } else {
      res.status(404).end();
    }
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode || err?.$response?.statusCode;
    if (status === 404 || err?.Code === "NoSuchKey") {
      return res.status(404).end();
    }
    console.error("Error sirviendo archivo desde S3", err);
    return res.status(500).json({ message: "No se pudo obtener el archivo" });
  }
});

// Ruta raíz
app.get("/", (req, res) => {
  res.send("API Project G funcionando");
});

// Endpoints de salud y readiness
app.get('/health', (_req, res) => res.json({ status: 'ok' }));
app.get('/readiness', async (_req, res) => {
  try {
    // Patch enums required by order flow (idempotente)
    try {
      await pool.query(`
      DO $$ BEGIN
        PERFORM 1 FROM pg_type WHERE typname = 'order_status';
        IF FOUND THEN
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CREATED';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAYMENT_PENDING';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'PAID_HELD';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERY_IN_PROGRESS';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DELIVERED_BY_SELLER';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CONFIRMED_BY_BUYER';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'RELEASED';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'DISPUTED';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'REFUNDED';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'CANCELLED';
          ALTER TYPE order_status ADD VALUE IF NOT EXISTS 'FAILED';
        ELSE
          CREATE TYPE order_status AS ENUM (
            'CREATED','PAYMENT_PENDING','PAID_HELD','DELIVERED_BY_SELLER',
            'CONFIRMED_BY_BUYER','RELEASED','DISPUTED','REFUNDED','CANCELLED','FAILED'
          );
        END IF;

        PERFORM 1 FROM pg_type WHERE typname = 'payment_status';
        IF FOUND THEN
          ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'INIT';
          ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'AUTHORIZED';
          ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'COMMITTED';
          ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'FAILED';
          ALTER TYPE payment_status ADD VALUE IF NOT EXISTS 'REVERSED';
        ELSE
          CREATE TYPE payment_status AS ENUM ('INIT','AUTHORIZED','COMMITTED','FAILED','REVERSED');
        END IF;
      END $$;`);
      await pool.query("ALTER TABLE IF EXISTS orders   ALTER COLUMN status SET DEFAULT 'CREATED'");
      await pool.query("ALTER TABLE IF EXISTS payments ALTER COLUMN status SET DEFAULT 'INIT'");
    } catch (e) {
      console.warn('Bootstrap enums falló:', e?.message || e);
    }
    await pool.query('SELECT 1');
    return res.json({ db: 'ok' });
  } catch (e) {
    return res.status(500).json({ db: 'down' });
  }
});

const srv = app.listen(PORT, () => {
  console.log(`Servidor backend escuchando en http://localhost:${PORT}`);
});
initWs(srv);
startPaymentCleanup();

// Manejo de errores al final
app.use(errorHandler);

// Bootstrap: asegurar columnas/tablas requeridas y crear super admin si falta
(async () => {
  try {
    // users: nombre, role, is_verified, status, is_superadmin, username
    await pool.query(`
      ALTER TABLE IF EXISTS users
        ADD COLUMN IF NOT EXISTS nombre TEXT,
        ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user',
        ADD COLUMN IF NOT EXISTS is_verified BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active',
        ADD COLUMN IF NOT EXISTS is_superadmin BOOLEAN NOT NULL DEFAULT FALSE,
        ADD COLUMN IF NOT EXISTS username VARCHAR(32),
        ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
    `);

    // verification_requests table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS verification_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        payload JSONB,
        status TEXT NOT NULL DEFAULT 'pending',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        decided_at TIMESTAMPTZ
      );
      CREATE INDEX IF NOT EXISTS idx_verif_user ON verification_requests(user_id);
      CREATE INDEX IF NOT EXISTS idx_verif_status ON verification_requests(status);
    `);

    // order_messages table (chat por orden)
    try {
      const t = await pool.query(
        "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='orders' AND column_name='id' LIMIT 1"
      );
      const orderIdType = (t.rows?.[0]?.data_type || '').toLowerCase();
      let orderColType = 'uuid';
      if (orderIdType.includes('bigint') || orderIdType.includes('integer')) orderColType = 'bigint';

      const tu = await pool.query(
        "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='id' LIMIT 1"
      );
      const userIdType = (tu.rows?.[0]?.data_type || '').toLowerCase();
      let userColType = 'uuid';
      if (userIdType.includes('bigint') || userIdType.includes('integer')) userColType = 'bigint';

      await pool.query(
        `CREATE TABLE IF NOT EXISTS order_messages (
          id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          order_id ${orderColType} NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          sender_id ${userColType} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          body TEXT,
          image_url TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );`
      );
      await pool.query('CREATE INDEX IF NOT EXISTS idx_order_messages_order ON order_messages(order_id)');
      await pool.query('CREATE INDEX IF NOT EXISTS idx_order_messages_created ON order_messages(created_at)');
    } catch (e) {
      console.warn('Bootstrap order_messages falló:', e?.message || e);
    }

    // order_reads table (lecturas)
    try {
      const t2 = await pool.query(
        "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='orders' AND column_name='id' LIMIT 1"
      );
      const orderIdType2 = (t2.rows?.[0]?.data_type || '').toLowerCase();
      let orderColType2 = 'uuid';
      if (orderIdType2.includes('bigint') || orderIdType2.includes('integer')) orderColType2 = 'bigint';

      const tu2 = await pool.query(
        "SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='users' AND column_name='id' LIMIT 1"
      );
      const userIdType2 = (tu2.rows?.[0]?.data_type || '').toLowerCase();
      let userColType2 = 'uuid';
      if (userIdType2.includes('bigint') || userIdType2.includes('integer')) userColType2 = 'bigint';

      await pool.query(`
        CREATE TABLE IF NOT EXISTS order_reads (
          order_id ${orderColType2} NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
          user_id ${userColType2} NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          last_read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          PRIMARY KEY(order_id, user_id)
        );
      `);
    } catch (e) {
      console.warn('Bootstrap order_reads falló:', e?.message || e);
    }
    // auctions: columnas opcionales (title y preview)
    try {
      await pool.query(`
        ALTER TABLE IF EXISTS auctions
          ADD COLUMN IF NOT EXISTS title TEXT,
          ADD COLUMN IF NOT EXISTS preview_image TEXT;
      `);
    } catch (e) {
      console.warn('Bootstrap auctions fall?:', e?.message || e);
    }

    // INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA: asegurar columnas de enlace
    try {
      await pool.query(`
        ALTER TABLE IF EXISTS orders
          ADD COLUMN IF NOT EXISTS auction_id UUID REFERENCES auctions(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_orders_auction ON orders(auction_id);
        ALTER TABLE IF EXISTS listings
          ADD COLUMN IF NOT EXISTS auction_id UUID REFERENCES auctions(id) ON DELETE SET NULL;
        CREATE INDEX IF NOT EXISTS idx_listings_auction ON listings(auction_id);
      `);
    } catch (e) {
      console.warn('Bootstrap auction links fallo:', e?.message || e);
    }
    // FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA


    await ensureOrderEnumValues();
    await ensurePaymentStatusValues();
    await ensureSuperAdmin();
  } catch (e) {
    console.warn("Bootstrap parcial falló:", e?.message || e);
  }
})();

// Seed de demostración (no afecta producción)
(async () => {
  try {
    if (process.env.SEED_DEMO !== "true") return;
    // Verifica si existe tabla products
    const exists = await pool.query(
      "SELECT to_regclass('public.products') as t"
    );
    if (!exists.rows[0] || !exists.rows[0].t) return;

    const { rows } = await pool.query(
      "SELECT COUNT(1)::int AS c FROM products"
    );
    const count = rows?.[0]?.c || 0;
    if (count >= 40) return;

    const demo = [
      ["Cuenta Smurf LoL", "Nivel 30 con campeones básicos", 8500, "Cuentas", "https://source.unsplash.com/featured/400x300?league-of-legends", 5],
      ["Skin CS2 AWP", "AWP skin popular para destacar", 12000, "Items", "https://source.unsplash.com/featured/400x300?csgo", 8],
      ["Diseño banner Twitch", "Diseño profesional para tu canal", 18000, "Disenos", "https://source.unsplash.com/featured/400x300?design", 10],
      ["Coaching Valorant", "Sesión 1h con Coach Radiant", 20000, "Coaching", "https://source.unsplash.com/featured/400x300?valorant", 20],
      ["Edición de logo", "Logo estilizado para eSports", 15000, "Servicios Creativos", "https://source.unsplash.com/featured/400x300?logo", 15],
      ["Gift Card Steam $10", "Código digital inmediato", 9500, "Gift Cards", "https://source.unsplash.com/featured/400x300?steam", 50],
    ];
    // Genera hasta 40 variaciones
    const values = [];

    // Vendedor: superadmin si existe
    const superAdminRow = await pool.query(
      "SELECT id FROM users WHERE is_superadmin = TRUE ORDER BY created_at ASC LIMIT 1"
    );
    const superAdminId = superAdminRow.rows?.[0]?.id || null;
    for (let i = 0; i < 40; i += 1) {
      const base = demo[i % demo.length];
      const price = base[2] + (i % 5) * 500;
      const stock = Math.max(1, base[5] - (i % 7));
      values.push({
        name: `${base[0]} #${(i + 1).toString().padStart(2, "0")}`,
        description: base[1],
        price,
        category: base[3],
        image: base[4],
        stock,
        sellerId: superAdminId,
      });
    }

    const text = `INSERT INTO products (name, description, price, category, thumbnail_url, stock, status, seller_id)
                  VALUES ${values
                    .map(
                      (_, idx) =>
                        `($${idx * 7 + 1}, $${idx * 7 + 2}, $${idx * 7 + 3}, $${idx * 7 + 4}, $${idx * 7 + 5}, $${idx * 7 + 6}, 'published', $${idx * 7 + 7})`
                    )
                    .join(",")}`;
    const params = values.flatMap((v) => [
      v.name,
      v.description,
      v.price,
      v.category,
      v.image,
      v.stock,
      v.sellerId,
    ]);
    await pool.query(text, params);
    console.log("Seed DEMO: productos insertados");
  } catch (err) {
    console.warn("Seed DEMO omitido:", err?.message || err);
  }
})();
