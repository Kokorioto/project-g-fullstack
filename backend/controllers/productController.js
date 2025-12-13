import { pool } from "../config/db.js";
import fs from "fs";
import path from "path";
import { notify } from "../services/notifications.js";
import { toPublicUrl } from "../utils/uploads.js";
import { isS3Enabled, buildS3Key, putObject } from "../services/s3Service.js";

const PUBLIC_BASE_ORIGIN =
  process.env.PUBLIC_BASE_URL ||
  process.env.API_PUBLIC_URL ||
  process.env.API_BASE_URL ||
  process.env.APP_URL ||
  "";
const USE_S3 = isS3Enabled();
const DEFAULT_UPLOAD_SUBDIR = "products";

function ensureDir(p) {
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
}

const inferExtension = (name, mime) => {
  const extFromName = path.extname(name || "").replace(".", "");
  if (extFromName) return extFromName;
  if (mime && mime.includes("/")) {
    return mime.split("/")[1].split("+")[0];
  }
  return "bin";
};

const toUploadsUrl = (req, uploadPath) => {
  if (!uploadPath) return null;
  const normalized = uploadPath.startsWith("/uploads")
    ? uploadPath
    : uploadPath.startsWith("uploads")
    ? `/${uploadPath}`
    : uploadPath;
  if (PUBLIC_BASE_ORIGIN) return new URL(normalized, PUBLIC_BASE_ORIGIN).toString();
  return toPublicUrl(req, normalized);
};

async function storeBuffer({ req, buffer, mime, folder = DEFAULT_UPLOAD_SUBDIR, originalName = "upload" }) {
  if (USE_S3) {
    const key = buildS3Key(folder, originalName);
    await putObject({
      key,
      body: buffer,
      contentType: mime,
    });
    return toUploadsUrl(req, `/${key}`);
  }
  const now = new Date();
  const dir = path.resolve(
    process.cwd(),
    "uploads",
    folder,
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, "0")
  );
  ensureDir(dir);
  const filename = `${Date.now()}.${inferExtension(originalName, mime)}`;
  const abs = path.join(dir, filename);
  fs.writeFileSync(abs, buffer);
  return buildPublicUrl(abs);
}

function buildPublicUrl(absPath) {
  const i = absPath.lastIndexOf(path.sep + "uploads" + path.sep);
  const rel =
    i >= 0 ? absPath.substring(i + "uploads".length + 1) : path.basename(absPath);
  const base = PUBLIC_BASE_ORIGIN;
  const normalisedRel = rel.replace(/\\/g, "/").replace(/^\/+/, "");
  const urlPath = `/uploads/${normalisedRel}`;
  return base ? new URL(urlPath, base).toString() : urlPath;
}

async function saveDataUrl(dataUrl, req, folder = DEFAULT_UPLOAD_SUBDIR) {
  const m =
    /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!m) return null;
  const mime = m[1];
  const buf = Buffer.from(m[2], "base64");
  const ext = inferExtension(null, mime) || "png";
  const originalName = `inline.${ext}`;
  return storeBuffer({
    req,
    buffer: buf,
    mime,
    folder,
    originalName,
  });
}

const normaliseImageUrl = (value) => {
  if (!value) return "";
  const raw = String(value).trim();
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }
  if (raw.startsWith("/uploads")) {
    return PUBLIC_BASE_ORIGIN ? new URL(raw, PUBLIC_BASE_ORIGIN).toString() : raw;
  }
  if (raw.startsWith("uploads")) {
    const rel = `/${raw}`;
    return PUBLIC_BASE_ORIGIN ? new URL(rel, PUBLIC_BASE_ORIGIN).toString() : rel;
  }
  return raw;
};

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 48;

const parseNumber = (value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
};

const normaliseCategories = (raw) => {
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : String(raw).split(",");
  return arr.map((v) => String(v).trim()).filter(Boolean);
};

const slugifyLocal = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const findOrCreateGame = async (client, raw) => {
  if (!raw) return null;
  const slug = slugifyLocal(String(raw));
  if (!slug || slug === "otros" || slug === "otro") return null;
  const name = String(raw).trim();
  const existing = await client.query("SELECT id FROM games WHERE slug = $1 OR LOWER(name) = LOWER($2)", [
    slug,
    name,
  ]);
  if (existing.rowCount > 0) return existing.rows[0].id;
  const inserted = await client.query(
    "INSERT INTO games (name, slug) VALUES ($1,$2) ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id",
    [name, slug]
  );
  return inserted.rows[0]?.id || null;
};

const PRODUCT_SELECT = `
  SELECT l.id,
         l.title,
         l.description,
         l.price_clp,
         COALESCE(l.category, g.name, 'General') AS category,
         COALESCE(l.thumbnail_url, l.image_url, '') AS image_url,
         COALESCE(l.delivery_time_hours, 0) AS delivery_time_hours,
         COALESCE(l.stock, 0) AS stock,
         COALESCE(l.status, CASE WHEN l.is_active THEN 'published' ELSE 'draft' END) AS status,
         l.is_active,
         l.created_at,
         l.seller_id,
         COALESCE(u.nombre, u.username, u.email) AS vendor_name,
         u.id AS vendor_id,
         g.name AS game_name,
         g.slug AS game_slug,
         COALESCE(
           (SELECT COUNT(1)
            FROM orders o
            WHERE o.listing_id = l.id
           ),0) AS sales_count,
         ROUND(
           COALESCE(
             (SELECT AVG(rt.score) FROM ratings rt WHERE rt.ratee_id = l.seller_id),
             0
           )::numeric,
           1
         ) AS vendor_rating,
         COALESCE(
           (SELECT COUNT(1) FROM ratings rt WHERE rt.ratee_id = l.seller_id),
           0
         ) AS vendor_rating_count,
         COALESCE(
           (SELECT COUNT(1) FROM orders os
             WHERE os.seller_id = l.seller_id
               AND os.status IN ('RELEASED','CONFIRMED_BY_BUYER')
           ),0) AS vendor_total_sales,
         COUNT(*) OVER() AS total_items
  FROM listings l
  LEFT JOIN users u ON u.id = l.seller_id
  LEFT JOIN games g ON g.id = l.game_id
`;

const mapRowToProduct = (row) => ({
  id: row.id,
  name: row.title,
  description: row.description,
  price: Number(row.price_clp),
  category: row.category || "General",
  imageUrl: normaliseImageUrl(row.image_url),
  deliveryTimeHours: Number(row.delivery_time_hours || 0),
  stock: row.stock != null ? Number(row.stock) : null,
  status: row.status || (row.is_active ? "published" : "draft"),
  createdAt: row.created_at,
  sellerId: row.seller_id,
  listingId: row.id,
  vendorName: row.vendor_name,
  vendorId: row.vendor_id,
  gameName: row.game_name,
  gameSlug: row.game_slug,
  salesCount: Number(row.sales_count || 0),
  vendorRatingCount: Number(row.vendor_rating_count || 0),
  vendorTotalSales: Number(row.vendor_total_sales || 0),
  vendorRating: row.vendor_rating !== null ? Number(row.vendor_rating) : null,
});

const fetchListingById = async (id) => {
  const { rows } = await pool.query(`${PRODUCT_SELECT} WHERE l.id=$1`, [id]);
  return rows[0] || null;
};

export const listProducts = async (req, res) => {
  const {
    search,
    categories: rawCategories,
    minPrice: rawMin,
    maxPrice: rawMax,
    sort = "newest",
    limit: rawLimit,
    page: rawPage,
    game: rawGame,
  } = req.query;
  const limit = Math.max(
    1,
    Math.min(parseNumber(rawLimit) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)
  );
  const page = Math.max(parseNumber(rawPage) || 1, 1);
  const offset = (page - 1) * limit;

  const minPrice = parseNumber(rawMin);
  const maxPrice = parseNumber(rawMax);
  const categories = normaliseCategories(rawCategories);
  const gameFilter = rawGame ? String(rawGame).trim().toLowerCase() : null;

  const filters = [];
  const values = [];
  let i = 1;

  if (search) {
    filters.push(
      `(LOWER(l.title) LIKE $${i} OR LOWER(l.description) LIKE $${i})`
    );
    values.push(`%${String(search).toLowerCase()}%`);
    i += 1;
  }
  if (categories.length) {
    filters.push(
      `(${categories
        .map((_, k) => `LOWER(l.category)=LOWER($${i + k})`)
        .join(" OR ")})`
    );
    values.push(...categories);
    i += categories.length;
  }
  if (gameFilter) {
    filters.push(`LOWER(g.slug) = $${i}`);
    values.push(gameFilter);
    i += 1;
  }
  if (minPrice !== undefined) {
    filters.push(`l.price_clp >= $${i}`);
    values.push(minPrice);
    i += 1;
  }
  if (maxPrice !== undefined) {
    filters.push(`l.price_clp <= $${i}`);
    values.push(maxPrice);
    i += 1;
  }
  filters.push(
    `(COALESCE(l.status, CASE WHEN l.is_active THEN 'published' ELSE 'draft' END) = 'published')`
  );

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  let order = "ORDER BY l.created_at DESC NULLS LAST, l.id DESC";
  if (sort === "price_asc")
    order = "ORDER BY l.price_clp ASC NULLS LAST, l.created_at DESC";
  if (sort === "price_desc")
    order = "ORDER BY l.price_clp DESC NULLS LAST, l.created_at DESC";
  if (sort === "name") order = "ORDER BY l.title ASC, l.created_at DESC";

  const query = `
    ${PRODUCT_SELECT}
    ${where}
    ${order}
    LIMIT $${i}
    OFFSET $${i + 1}
  `;
  try {
    const [countResult, dataResult] = await Promise.all([
      pool.query(
        `SELECT COUNT(*)::int AS total FROM listings l LEFT JOIN games g ON g.id = l.game_id ${where}`,
        values
      ),
      pool.query(query, [...values, limit, offset]),
    ]);
    const totalItems = countResult.rows[0]?.total
      ? Number(countResult.rows[0].total)
      : 0;
    const rows = dataResult.rows;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    const hasMore = page < totalPages;
    return res.json({
      items: rows.map(mapRowToProduct),
      meta: { page, limit, totalItems, totalPages, hasMore },
    });
  } catch (e) {
    console.error("Error al cargar productos", e);
    return res.status(500).json({ message: "Error al cargar productos" });
  }
};

export const getProductById = async (req, res) => {
  const { id } = req.params;
  try {
    const row = await fetchListingById(id);
    if (!row)
      return res.status(404).json({ message: "Producto no encontrado" });
    return res.json(mapRowToProduct(row));
  } catch (e) {
    console.error("Error al obtener producto", e);
    return res.status(500).json({ message: "Error al obtener producto" });
  }
};

export const createProduct = async (req, res) => {
  const {
    name,
    description,
    price,
    category,
    imageUrl,
    deliveryTimeHours,
    stock,
    game,
    gameSlug,
  } = req.body || {};
  const sellerId = req.user?.id;
  if (!sellerId) {
    return res.status(401).json({ message: "Usuario no autenticado" });
  }
  if (
    !name ||
    !description ||
    price === undefined ||
    price === null
  ) {
    return res
      .status(400)
      .json({ message: "Nombre, descripción y precio son obligatorios" });
  }

  const numericPrice = Number(price);
  if (
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0 ||
    numericPrice > 10000000
  ) {
    return res.status(400).json({ message: "Precio inválido" });
  }
  const numericDeliveryTime =
    deliveryTimeHours !== undefined && deliveryTimeHours !== null
      ? Number(deliveryTimeHours)
      : null;
  const numericStock =
    stock !== undefined && stock !== null ? Number(stock) : 1;
  const trimmedName = String(name).trim();
  const trimmedDesc = String(description).trim();
  if (trimmedName.length < 3 || trimmedName.length > 100) {
    return res
      .status(400)
      .json({ message: "Nombre debe tener 3 a 100 caracteres" });
  }
  if (trimmedDesc.length < 10 || trimmedDesc.length > 2000) {
    return res
      .status(400)
      .json({ message: "Descripción debe tener 10 a 2000 caracteres" });
  }

  const columns = [
    "seller_id",
    "title",
    "description",
    "price_clp",
    "stock",
    "is_active",
    "status",
  ];
  const placeholders = ["$1", "$2", "$3", "$4", "$5", "$6", "$7"];
  const values = [
    sellerId,
    trimmedName,
    trimmedDesc,
    numericPrice,
    Math.max(0, Math.floor(numericStock)),
    true,
    "published",
  ];
  let idx = placeholders.length + 1;
  if (category) {
    columns.push("category");
    placeholders.push(`$${idx}`);
    values.push(String(category).trim());
    idx += 1;
  }
  if (numericDeliveryTime !== null && Number.isFinite(numericDeliveryTime)) {
    columns.push("delivery_time_hours");
    placeholders.push(`$${idx}`);
    values.push(numericDeliveryTime);
    idx += 1;
  }
  // Resolver juego (opcional)
  const gameInput = gameSlug || game;
  if (gameInput) {
    try {
      const gameId = await findOrCreateGame(pool, gameInput);
      if (gameId) {
        columns.push("game_id");
        placeholders.push(`$${idx}`);
        values.push(gameId);
        idx += 1;
      }
    } catch (e) {
      console.error("No se pudo asociar juego", e);
    }
  }

  try {
    if (imageUrl && /^https?:\/\//i.test(String(imageUrl).trim())) {
      columns.push("thumbnail_url");
      placeholders.push(`$${idx}`);
      values.push(String(imageUrl).trim());
      idx += 1;
    } else if (req.file && (req.file.path || req.file.buffer)) {
      const publicUrl = USE_S3 && req.file.buffer
        ? await storeBuffer({
            req,
            buffer: req.file.buffer,
            mime: req.file.mimetype,
            folder: DEFAULT_UPLOAD_SUBDIR,
            originalName: req.file.originalname || "image",
          })
        : buildPublicUrl(req.file.path);
      if (publicUrl) {
        columns.push("thumbnail_url");
        placeholders.push(`$${idx}`);
        values.push(publicUrl);
        idx += 1;
      }
    } else if (imageUrl && String(imageUrl).startsWith("data:")) {
      const saved = await saveDataUrl(imageUrl, req, DEFAULT_UPLOAD_SUBDIR);
      if (saved) {
        columns.push("thumbnail_url");
        placeholders.push(`$${idx}`);
        values.push(saved);
        idx += 1;
      }
    }
  } catch {}

  const insertQuery = `
    INSERT INTO listings (${columns.join(",")})
    VALUES (${placeholders.join(",")})
    RETURNING id
  `;
  try {
    const { rows } = await pool.query(insertQuery, values);
    const created = await fetchListingById(rows[0].id);
    return res.status(201).json(mapRowToProduct(created));
  } catch (e) {
    console.error("Error al crear producto", e);
    return res.status(500).json({ message: "Error al crear producto" });
  }
};

export const updateProduct = async (req, res) => {
  const { id } = req.params;
  const {
    name,
    description,
    price,
    category,
    imageUrl,
    deliveryTimeHours,
    stock,
    status,
    game,
    gameSlug,
  } = req.body || {};
  const actor = req.user || {};
  try {
    const { rows: found } = await pool.query(
      "SELECT seller_id FROM listings WHERE id=$1",
      [id]
    );
    if (found.length === 0) {
      return res.status(404).json({ message: "Producto no encontrado" });
    }
    const ownerId = found[0].seller_id;
    const isOwner =
      actor &&
      actor.id &&
      ownerId &&
      String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === "admin" || actor.isSuperadmin);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "No autorizado" });
    }

    const sets = [];
    const values = [];
    let i = 1;

    if (name !== undefined) {
      sets.push(`title = $${i}`);
      values.push(String(name).trim());
      i += 1;
    }
    if (description !== undefined) {
      sets.push(`description = $${i}`);
      values.push(String(description).trim());
      i += 1;
    }
    if (price !== undefined) {
      const numericPrice = Number(price);
      if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
        return res.status(400).json({ message: "Precio inválido" });
      }
      sets.push(`price_clp = $${i}`);
      values.push(numericPrice);
      i += 1;
    }
    if (category !== undefined) {
      sets.push(`category = $${i}`);
      values.push(category ? String(category).trim() : null);
      i += 1;
    }
    if (deliveryTimeHours !== undefined) {
      const numericDelivery =
        deliveryTimeHours === null ? null : Number(deliveryTimeHours);
      if (numericDelivery !== null && !Number.isFinite(numericDelivery)) {
        return res.status(400).json({ message: "Tiempo de entrega inválido" });
      }
      sets.push(`delivery_time_hours = $${i}`);
      values.push(numericDelivery);
      i += 1;
    }
    if (stock !== undefined) {
      const numericStock = Number(stock);
      if (!Number.isFinite(numericStock) || numericStock < 0) {
        return res.status(400).json({ message: "Stock inválido" });
      }
      sets.push(`stock = $${i}`);
      values.push(Math.floor(numericStock));
      i += 1;
    }
    if (game !== undefined || gameSlug !== undefined) {
      const input = gameSlug || game;
      const gameId = input ? await findOrCreateGame(pool, input) : null;
      sets.push(`game_id = $${i}`);
      values.push(gameId);
      i += 1;
    }
    if (status !== undefined) {
      sets.push(`status = $${i}`);
      values.push(String(status));
      i += 1;
      if (String(status) === "published") {
        sets.push(`is_active = TRUE`);
      } else if (String(status) === "archived") {
        sets.push(`is_active = FALSE`);
      }
    }

    try {
      if (
        imageUrl &&
        /^https?:\/\//i.test(String(imageUrl).trim())
      ) {
        sets.push(`thumbnail_url = $${i}`);
        values.push(String(imageUrl).trim());
        i += 1;
      } else if (req.file && (req.file.path || req.file.buffer)) {
        const publicUrl = USE_S3 && req.file.buffer
          ? await storeBuffer({
              req,
              buffer: req.file.buffer,
              mime: req.file.mimetype,
              folder: DEFAULT_UPLOAD_SUBDIR,
              originalName: req.file.originalname || "image",
            })
          : buildPublicUrl(req.file.path);
        if (publicUrl) {
          sets.push(`thumbnail_url = $${i}`);
          values.push(publicUrl);
          i += 1;
        }
      } else if (imageUrl && String(imageUrl).startsWith("data:")) {
        const saved = await saveDataUrl(imageUrl, req, DEFAULT_UPLOAD_SUBDIR);
        if (saved) {
          sets.push(`thumbnail_url = $${i}`);
          values.push(saved);
          i += 1;
        }
      }
    } catch {}

    if (sets.length === 0) {
      const row = await fetchListingById(id);
      if (!row)
        return res.status(404).json({ message: "Producto no encontrado" });
      return res.json(mapRowToProduct(row));
    }

    await pool.query(
      `UPDATE listings SET ${sets.join(", ")}, updated_at = now() WHERE id = $${
        i
      }`,
      [...values, id]
    );
    const updated = await fetchListingById(id);
    return res.json(mapRowToProduct(updated));
  } catch (e) {
    console.error("Error al actualizar producto", e);
    return res.status(500).json({ message: "Error al actualizar producto" });
  }
};

export const deleteProduct = async (req, res) => {
  const { id } = req.params;
  const actor = req.user || {};
  try {
    const { rows: found } = await pool.query(
      "SELECT seller_id FROM listings WHERE id=$1",
      [id]
    );
    if (found.length === 0) {
      return res.status(404).json({ message: "Producto no encontrado" });
    }
    const ownerId = found[0].seller_id;
    const isOwner =
      actor &&
      actor.id &&
      ownerId &&
      String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === "admin" || actor.isSuperadmin);
    if (!isOwner && !isAdmin) {
      return res.status(403).json({ message: "No autorizado" });
    }
    await pool.query(
      "UPDATE listings SET is_active = FALSE, status = 'archived', updated_at = now() WHERE id=$1",
      [id]
    );
    return res.json({ ok: true });
  } catch (e) {
    console.error("Error al eliminar producto", e);
    return res.status(500).json({ message: "Error al eliminar producto" });
  }
};
export const listGames = async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT id, name, slug FROM games ORDER BY name ASC');
    return res.json(rows);
  } catch (err) {
    console.error('Error listando juegos', err);
    return res.status(500).json({ message: 'No se pudieron cargar los juegos' });
  }
};

export const askListingQuestion = async (req, res) => {
  const buyerId = req.user.id;
  const { id } = req.params;
  const { question } = req.body || {};
  if (!question || !String(question).trim()) {
    return res.status(422).json({ message: 'La pregunta no puede estar vacía' });
  }
  try {
    const listing = await pool.query('SELECT id, seller_id, title FROM listings WHERE id=$1', [id]);
    if (listing.rowCount === 0) return res.status(404).json({ message: 'Publicación no existe' });
    const sellerId = listing.rows[0].seller_id;
    if (String(sellerId) === String(buyerId)) {
      return res.status(400).json({ message: 'No puedes consultarte a ti mismo' });
    }
    const { rows } = await pool.query(
      `INSERT INTO listing_questions(listing_id, buyer_id, question)
       VALUES ($1,$2,$3) RETURNING id, question, created_at`,
      [id, buyerId, String(question).trim()]
    );
    try {
      await notify(sellerId, 'LISTING_QUESTION', { listing_id: id, question_id: rows[0].id });
    } catch {}
    return res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Error enviando pregunta', err);
    return res.status(500).json({ message: 'No se pudo enviar la pregunta' });
  }
};

export const listListingQuestions = async (req, res) => {
  const actor = req.user;
  const { id } = req.params;
  if (!actor) return res.status(401).json({ message: "No autenticado" });
  try {
    const listing = await pool.query("SELECT id, seller_id FROM listings WHERE id=$1", [id]);
    if (listing.rowCount === 0) return res.status(404).json({ message: "Publicación no existe" });
    const sellerId = listing.rows[0].seller_id;
    const isSeller = String(sellerId) === String(actor.id);
    const isAdmin = actor.role === "admin" || actor.isSuperadmin;
    const params = [id];
    let filterByBuyer = "";
    if (!isSeller && !isAdmin) {
      filterByBuyer = "AND q.buyer_id = $2";
      params.push(actor.id);
    }
    const { rows } = await pool.query(
      `SELECT q.id,
              q.question,
              q.answer,
              q.created_at,
              q.answered_at,
              q.buyer_id,
              COALESCE(u.nombre, u.username, u.email) AS buyer_name
       FROM listing_questions q
       LEFT JOIN users u ON u.id = q.buyer_id
       WHERE q.listing_id = $1
       ${filterByBuyer}
       ORDER BY q.created_at DESC`,
      params
    );
    return res.json(rows);
  } catch (e) {
    console.error("Error listando preguntas", e);
    return res.status(500).json({ message: "No se pudieron cargar las preguntas" });
  }
};

export const answerListingQuestion = async (req, res) => {
  const actor = req.user;
  const { id, questionId } = req.params;
  const { answer } = req.body || {};
  const trimmed = String(answer || "").trim();
  if (!trimmed) return res.status(422).json({ message: "La respuesta no puede estar vacía" });
  try {
    const listing = await pool.query("SELECT seller_id FROM listings WHERE id=$1", [id]);
    if (listing.rowCount === 0) return res.status(404).json({ message: "Publicación no existe" });
    const sellerId = listing.rows[0].seller_id;
    const isSeller = String(sellerId) === String(actor?.id);
    const isAdmin = actor && (actor.role === "admin" || actor.isSuperadmin);
    if (!isSeller && !isAdmin) return res.status(403).json({ message: "No autorizado" });

    const existing = await pool.query(
      "SELECT id, buyer_id FROM listing_questions WHERE id=$1 AND listing_id=$2",
      [questionId, id]
    );
    if (existing.rowCount === 0) return res.status(404).json({ message: "Pregunta no encontrada" });
    const buyerId = existing.rows[0].buyer_id;

    const { rows } = await pool.query(
      `UPDATE listing_questions
       SET answer = $1,
           answered_at = now(),
           answered_by = $2
       WHERE id = $3
       RETURNING id, question, answer, answered_at, buyer_id, created_at`,
      [trimmed, actor.id, questionId]
    );
    try {
      await notify(buyerId, "LISTING_ANSWER", { listing_id: id, question_id: questionId });
    } catch {}
    return res.json(rows[0]);
  } catch (e) {
    console.error("Error respondiendo pregunta", e);
    return res.status(500).json({ message: "No se pudo responder la pregunta" });
  }
};
