import { pool } from "../config/db.js";
import fs from "fs";
import path from "path";

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function buildPublicUrl(absPath) {
  const idx = absPath.lastIndexOf(`${path.sep}uploads${path.sep}`);
  const rel = idx >= 0 ? absPath.substring(idx + "uploads".length + 1) : path.basename(absPath);
  const base = process.env.PUBLIC_BASE_URL || "";
  const urlPath = `/uploads${rel.replace(/[\\]/g, "/")}`;
  return base ? new URL(urlPath, base).toString() : urlPath;
}

function saveDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(String(dataUrl || ""));
  if (!match) return null;
  const mime = match[1];
  const buffer = Buffer.from(match[2], "base64");
  const ext = (mime.split("/")[1] || "png").split("+")[0];
  const now = new Date();
  const dir = path.resolve(
    process.cwd(),
    "uploads",
    "products",
    String(now.getUTCFullYear()),
    String(now.getUTCMonth() + 1).padStart(2, "0")
  );
  ensureDir(dir);
  const filename = `${Date.now()}.${ext}`;
  const abs = path.join(dir, filename);
  fs.writeFileSync(abs, buffer);
  return buildPublicUrl(abs);
}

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

const LISTING_SELECT = `
    l.id,
    l.title,
    l.description,
    l.price_clp,
    COALESCE(l.category, 'General') AS category,
    COALESCE(l.thumbnail_url, '') AS thumbnail_url,
    COALESCE(l.delivery_time_hours, 0) AS delivery_time_hours,
    COALESCE(l.stock, 0) AS stock,
    l.is_active,
    l.created_at,
    l.seller_id,
    COALESCE(u.nombre, u.username, u.email) AS vendor_name,
    u.id AS vendor_id,
    COALESCE((
      SELECT COUNT(1)
      FROM orders o
      WHERE o.listing_id = l.id
        AND o.status::text = ANY(ARRAY['PAID_HELD','DELIVERED_BY_SELLER','CONFIRMED_BY_BUYER','RELEASED'])
    ), 0) AS sales_count,
    ROUND(COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.reviewee_id = l.seller_id), 0)::numeric, 1) AS vendor_rating
`;

const LISTING_FROM = `
  FROM listings l
  LEFT JOIN users u ON u.id = l.seller_id
`;

const mapListing = (row) => {
  if (!row) return null;
  const price = row.price_clp !== null && row.price_clp !== undefined ? Number(row.price_clp) : null;
  const status = row.is_active ? "published" : "draft";
  return {
    id: row.id,
    name: row.title,
    description: row.description,
    price,
    category: row.category || "General",
    imageUrl: row.thumbnail_url || "",
    deliveryTimeHours: Number(row.delivery_time_hours || 0),
    stock: Number(row.stock || 0),
    status,
    createdAt: row.created_at,
    sellerId: row.seller_id,
    listingId: row.id,
    vendorName: row.vendor_name,
    vendorId: row.vendor_id,
    salesCount: Number(row.sales_count || 0),
    vendorRating: row.vendor_rating !== null ? Number(row.vendor_rating) : null,
  };
};

async function fetchListingById(id) {
  const { rows } = await pool.query(`SELECT ${LISTING_SELECT} ${LISTING_FROM} WHERE l.id = $1`, [id]);
  return rows.length ? mapListing(rows[0]) : null;
}

export const listProducts = async (req, res) => {
  const {
    search,
    categories: rawCategories,
    minPrice: rawMin,
    maxPrice: rawMax,
    sort = "newest",
    limit: rawLimit,
    page: rawPage,
  } = req.query;

  const limit = Math.max(1, Math.min(parseNumber(rawLimit) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE));
  const page = Math.max(parseNumber(rawPage) || 1, 1);
  const offset = (page - 1) * limit;

  const minPrice = parseNumber(rawMin);
  const maxPrice = parseNumber(rawMax);
  const categories = normaliseCategories(rawCategories);

  const filters = [];
  const values = [];
  let i = 1;

  if (search) {
    filters.push(`(LOWER(l.title) LIKE $${i} OR LOWER(l.description) LIKE $${i})`);
    values.push(`%${String(search).toLowerCase()}%`);
    i += 1;
  }
  if (categories.length) {
    const clause = categories.map((_, idx) => `LOWER(COALESCE(l.category,'')) = LOWER($${i + idx})`).join(" OR ");
    filters.push(`(${clause})`);
    values.push(...categories);
    i += categories.length;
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
  filters.push("l.is_active = TRUE");

  const where = filters.length ? `WHERE ${filters.join(" AND ")}` : "";
  let order = "ORDER BY l.created_at DESC NULLS LAST, l.id DESC";
  if (sort === "price_asc") order = "ORDER BY l.price_clp ASC NULLS LAST, l.created_at DESC";
  if (sort === "price_desc") order = "ORDER BY l.price_clp DESC NULLS LAST, l.created_at DESC";
  if (sort === "name") order = "ORDER BY l.title ASC, l.created_at DESC";

  const query = `
    SELECT ${LISTING_SELECT}, COUNT(*) OVER() AS total_items
    ${LISTING_FROM}
    ${where}
    ${order}
    LIMIT $${i}
    OFFSET $${i + 1}
  `;

  try {
    const { rows } = await pool.query(query, [...values, limit, offset]);
    const totalItems = rows[0]?.total_items ? Number(rows[0].total_items) : 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));
    return res.json({
      items: rows.map(mapListing),
      meta: { page, limit, totalItems, totalPages, hasMore: page < totalPages },
    });
  } catch (err) {
    console.error("Error al obtener productos", err);
    return res.status(500).json({ message: "Error al obtener productos" });
  }
};

export const getProductById = async (req, res) => {
  const { id } = req.params;
  if (!id) return res.status(400).json({ message: "Identificador de producto requerido" });
  try {
    const listing = await fetchListingById(id);
    if (!listing) return res.status(404).json({ message: "Producto no encontrado" });
    return res.json(listing);
  } catch (err) {
    console.error("Error al obtener producto", err);
    return res.status(500).json({ message: "Error al obtener producto" });
  }
};

export const createProduct = async (req, res) => {
  const { name, description, price, category, imageUrl, deliveryTimeHours, stock } = req.body || {};
  const sellerId = req.user?.id;

  if (!sellerId) return res.status(401).json({ message: "Usuario no autenticado" });
  if (!name || !description || price === undefined || price === null) {
    return res.status(400).json({ message: "Nombre, descripcion y precio son obligatorios" });
  }

  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 10000000) {
    return res.status(400).json({ message: "Precio invalido" });
  }

  const trimmedName = String(name).trim();
  const trimmedDesc = String(description).trim();
  if (trimmedName.length < 3 || trimmedName.length > 100) {
    return res.status(400).json({ message: "Nombre debe tener 3 a 100 caracteres" });
  }
  if (trimmedDesc.length < 10 || trimmedDesc.length > 2000) {
    return res.status(400).json({ message: "Descripcion debe tener 10 a 2000 caracteres" });
  }

  const columns = ["seller_id", "title", "description", "price_clp", "stock", "is_active"];
  const placeholders = ["$1", "$2", "$3", "$4", "$5", "$6"];
  const values = [
    sellerId,
    trimmedName,
    trimmedDesc,
    numericPrice,
    Math.max(0, Math.floor(Number(stock ?? 1))),
    true,
  ];
  let idx = placeholders.length + 1;

  if (category) {
    columns.push("category");
    placeholders.push(`$${idx}`);
    values.push(String(category).trim());
    idx += 1;
  }
  const numericDeliveryTime =
    deliveryTimeHours !== undefined && deliveryTimeHours !== null
      ? Number(deliveryTimeHours)
      : null;
  if (numericDeliveryTime !== null && Number.isFinite(numericDeliveryTime)) {
    columns.push("delivery_time_hours");
    placeholders.push(`$${idx}`);
    values.push(numericDeliveryTime);
    idx += 1;
  }

  let finalImage = null;
  if (imageUrl && /^https?:\/\//i.test(String(imageUrl))) {
    finalImage = String(imageUrl).trim();
  } else if (req.file?.path) {
    finalImage = buildPublicUrl(req.file.path);
  } else if (imageUrl && String(imageUrl).startsWith("data:")) {
    finalImage = saveDataUrl(imageUrl);
  }
  if (finalImage) {
    columns.push("thumbnail_url");
    placeholders.push(`$${idx}`);
    values.push(finalImage);
  }

  const insertSql = `INSERT INTO listings (${columns.join(",")})
                     VALUES (${placeholders.join(",")})
                     RETURNING id`;
  try {
    const { rows } = await pool.query(insertSql, values);
    const listing = await fetchListingById(rows[0].id);
    return res.status(201).json(listing);
  } catch (err) {
    console.error("Error al crear producto", err);
    return res.status(500).json({ message: "Error al crear producto" });
  }
};

export const updateProduct = async (req, res) => {
  const { id } = req.params;
  const actor = req.user || {};
  const { name, description, price, category, imageUrl, deliveryTimeHours, stock, status } =
    req.body || {};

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
    const n = Number(price);
    if (!Number.isFinite(n) || n <= 0 || n > 10000000) {
      return res.status(400).json({ message: "Precio invalido" });
    }
    sets.push(`price_clp = $${i}`);
    values.push(n);
    i += 1;
  }
  if (category !== undefined) {
    sets.push(`category = $${i}`);
    values.push(category ? String(category).trim() : null);
    i += 1;
  }
  if (req.file?.path) {
    sets.push(`thumbnail_url = $${i}`);
    values.push(buildPublicUrl(req.file.path));
    i += 1;
  } else if (imageUrl !== undefined) {
    let final = imageUrl ? String(imageUrl).trim() : null;
    if (final && final.startsWith("data:")) {
      final = saveDataUrl(final);
    }
    sets.push(`thumbnail_url = $${i}`);
    values.push(final);
    i += 1;
  }
  if (deliveryTimeHours !== undefined) {
    const d = Number(deliveryTimeHours);
    sets.push(`delivery_time_hours = $${i}`);
    values.push(Number.isFinite(d) ? d : null);
    i += 1;
  }
  if (stock !== undefined) {
    const s = Math.max(0, Math.floor(Number(stock) || 0));
    sets.push(`stock = $${i}`);
    values.push(s);
    i += 1;
  }
  if (status !== undefined) {
    const isActive = String(status).toLowerCase() === "published";
    sets.push(`is_active = $${i}`);
    values.push(isActive);
    i += 1;
  }

  if (!sets.length) {
    return res.status(400).json({ message: "Sin cambios" });
  }

  try {
    const { rows: found } = await pool.query("SELECT seller_id FROM listings WHERE id = $1", [id]);
    if (found.length === 0) return res.status(404).json({ message: "Producto no encontrado" });

    const ownerId = found[0].seller_id;
    const isOwner = actor && actor.id && ownerId && String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === "admin" || actor.isSuperadmin);
    if (!isOwner && !isAdmin) return res.status(403).json({ message: "No autorizado" });

    await pool.query(`UPDATE listings SET ${sets.join(", ")}, updated_at = now() WHERE id = $${i}`, [
      ...values,
      id,
    ]);
    const listing = await fetchListingById(id);
    return res.json(listing);
  } catch (err) {
    console.error("Error al actualizar producto", err);
    return res.status(500).json({ message: "Error al actualizar producto" });
  }
};

export const deleteProduct = async (req, res) => {
  const { id } = req.params;
  const actor = req.user || {};

  try {
    const { rows: found } = await pool.query("SELECT seller_id FROM listings WHERE id = $1", [id]);
    if (found.length === 0) return res.status(404).json({ message: "Producto no encontrado" });
    const ownerId = found[0].seller_id;
    const isOwner = actor && actor.id && ownerId && String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === "admin" || actor.isSuperadmin);
    if (!isOwner && !isAdmin) return res.status(403).json({ message: "No autorizado" });

    await pool.query("DELETE FROM listings WHERE id = $1", [id]);
    return res.json({ ok: true });
  } catch (err) {
    console.error("Error al eliminar producto", err);
    return res.status(500).json({ message: "Error al eliminar producto" });
  }
};
