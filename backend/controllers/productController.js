import { pool } from "../config/db.js";
import fs from 'fs';
import path from 'path';

// Helpers para manejo de imágenes
function ensureDir(p) { if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true }); }
function buildPublicUrl(absPath) {
  const i = absPath.lastIndexOf(path.sep + 'uploads' + path.sep);
  const rel = i >= 0 ? absPath.substring(i + 'uploads'.length + 1) : path.basename(absPath);
  const base = process.env.PUBLIC_BASE_URL || '';
  const urlPath = '/uploads' + rel.replace(/\\/g, '/');
  return base ? new URL(urlPath, base).toString() : urlPath;
}
function saveDataUrl(dataUrl) {
  const m = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(String(dataUrl||''));
  if (!m) return null;
  const mime = m[1];
  const buf = Buffer.from(m[2], 'base64');
  const ext = (mime.split('/')[1] || 'png').split('+')[0];
  const now = new Date();
  const dir = path.resolve(process.cwd(), 'uploads', 'products', String(now.getUTCFullYear()), String(now.getUTCMonth()+1).padStart(2,'0'));
  ensureDir(dir);
  const filename = `${Date.now()}.${ext}`;
  const abs = path.join(dir, filename);
  fs.writeFileSync(abs, buf);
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

export const listProducts = async (req, res) => {
  const { search, categories: rawCategories, minPrice: rawMin, maxPrice: rawMax, sort = "newest", limit: rawLimit, page: rawPage } = req.query;
  const limit = Math.max(1, Math.min(parseNumber(rawLimit) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE));
  const page = Math.max(parseNumber(rawPage) || 1, 1);
  const offset = (page - 1) * limit;

  const minPrice = parseNumber(rawMin);
  const maxPrice = parseNumber(rawMax);
  const categories = normaliseCategories(rawCategories);

  const filters = [];
  const values = [];
  let i = 1;

  if (search) { filters.push(`(LOWER(p.name) LIKE $${i} OR LOWER(p.description) LIKE $${i})`); values.push(`%${String(search).toLowerCase()}%`); i+=1; }
  if (categories.length) { filters.push(`(${categories.map((_, k)=>`LOWER(p.category)=LOWER($${i+k})`).join(' OR ')})`); values.push(...categories); i+=categories.length; }
  if (minPrice !== undefined) { filters.push(`p.price >= $${i}`); values.push(minPrice); i+=1; }
  if (maxPrice !== undefined) { filters.push(`p.price <= $${i}`); values.push(maxPrice); i+=1; }
  filters.push(`COALESCE(p.status,'published')='published'`);

  const where = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
  let order = "ORDER BY p.created_at DESC NULLS LAST, p.id DESC";
  if (sort === 'price_asc') order = "ORDER BY p.price ASC NULLS LAST, p.created_at DESC";
  if (sort === 'price_desc') order = "ORDER BY p.price DESC NULLS LAST, p.created_at DESC";
  if (sort === 'name') order = "ORDER BY p.name ASC, p.created_at DESC";

  const q = `
    SELECT p.id, p.name, p.description, p.price,
           COALESCE(p.category,'General') AS category,
           COALESCE(p.thumbnail_url, p.image_url, '') AS image_url,
           COALESCE(p.delivery_time_hours,0) AS delivery_time_hours,
           COALESCE(p.stock,0) AS stock,
           COALESCE(p.status,'published') AS status,
           p.created_at, p.seller_id, p.listing_id,
           COALESCE(u.nombre,u.username,u.email) AS vendor_name,
           u.id AS vendor_id,
           COALESCE((SELECT COUNT(1) FROM orders o WHERE o.listing_id = p.listing_id AND o.status IN ('PAID_HELD','DELIVERED_BY_SELLER','CONFIRMED_BY_BUYER','RELEASED')),0) AS sales_count,
           ROUND(COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.reviewee_id = p.seller_id),0)::numeric,1) AS vendor_rating,
           COUNT(*) OVER() AS total_items
    FROM products p
    LEFT JOIN users u ON u.id = p.seller_id
    ${where}
    ${order}
    LIMIT $${i}
    OFFSET $${i+1}
  `;
  try {
    const { rows } = await pool.query(q, [...values, limit, offset]);
    const totalItems = rows[0]?.total_items ? Number(rows[0].total_items) : 0;
    const totalPages = Math.max(1, Math.ceil(totalItems/limit));
    return res.json({
      items: rows.map((r)=>({
        id: r.id, name: r.name, description: r.description, price: r.price, category: r.category,
        imageUrl: r.image_url, deliveryTimeHours: r.delivery_time_hours, stock: r.stock, status: r.status,
        createdAt: r.created_at, sellerId: r.seller_id, listingId: r.listing_id,
        vendorName: r.vendor_name, vendorId: r.vendor_id,
        salesCount: Number(r.sales_count||0), vendorRating: r.vendor_rating!==null?Number(r.vendor_rating):null,
      })),
      meta: { page, limit, totalItems, totalPages, hasMore: page < totalPages },
    });
  } catch (e) {
    console.error('Error al obtener productos', e);
    return res.status(500).json({ message: 'Error al obtener productos' });
  }
};

export const getProductById = async (req, res) => {
  const { id } = req.params;
  if (!id) return res.status(400).json({ message: 'Identificador de producto requerido' });
  try {
    const { rows } = await pool.query(`
      SELECT p.id, p.name, p.description, p.price,
             COALESCE(p.category,'General') AS category,
             COALESCE(p.thumbnail_url, p.image_url, '') AS image_url,
             COALESCE(p.delivery_time_hours,0) AS delivery_time_hours,
             COALESCE(p.stock,0) AS stock,
             COALESCE(p.status,'published') AS status,
             p.created_at, p.seller_id, p.listing_id,
             COALESCE(u.nombre,u.username,u.email) AS vendor_name, u.id AS vendor_id,
             COALESCE((SELECT COUNT(1) FROM orders o WHERE o.listing_id = p.listing_id AND o.status IN ('PAID_HELD','DELIVERED_BY_SELLER','CONFIRMED_BY_BUYER','RELEASED')),0) AS sales_count,
             ROUND(COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.reviewee_id = p.seller_id),0)::numeric,1) AS vendor_rating
      FROM products p LEFT JOIN users u ON u.id = p.seller_id
      WHERE p.id = $1
    `,[id]);
    if (rows.length===0) return res.status(404).json({ message: 'Producto no encontrado' });
    let r = rows[0];
    // Si el producto no tiene listing aún, créalo para habilitar chat/checkout
    if (!r.listing_id) {
      try {
        const insL = await pool.query(
          `INSERT INTO listings (seller_id,title,description,price_clp,stock,is_active)
           VALUES ($1,$2,$3,$4,$5,true) RETURNING id`,
          [r.seller_id, r.name, r.description, r.price, r.stock]
        );
        const listingId = insL.rows[0].id;
        await pool.query('UPDATE products SET listing_id=$1 WHERE id=$2', [listingId, r.id]);
        r.listing_id = listingId;
      } catch {}
    }
    return res.json({
      id: r.id, name: r.name, description: r.description, price: r.price, category: r.category,
      imageUrl: r.image_url, deliveryTimeHours: r.delivery_time_hours, stock: r.stock, status: r.status,
      createdAt: r.created_at, sellerId: r.seller_id, vendorName: r.vendor_name, vendorId: r.vendor_id,
      listingId: r.listing_id, salesCount: Number(r.sales_count||0), vendorRating: r.vendor_rating!==null?Number(r.vendor_rating):null,
    });
  } catch (e) {
    console.error('Error al obtener producto', e);
    return res.status(500).json({ message: 'Error al obtener producto' });
  }
};

export const createProduct = async (req, res) => {
  const { name, description, price, category, imageUrl, deliveryTimeHours, stock } = req.body || {};
  const sellerId = req.user?.id;
  if (!sellerId) return res.status(401).json({ message: 'Usuario no autenticado' });
  if (!name || !description || price === undefined || price === null) return res.status(400).json({ message: 'Nombre, descripción y precio son obligatorios' });
  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0 || numericPrice > 10000000) return res.status(400).json({ message: 'Precio inválido' });
  const numericDeliveryTime = deliveryTimeHours !== undefined && deliveryTimeHours !== null ? Number(deliveryTimeHours) : null;
  const numericStock = stock !== undefined && stock !== null ? Number(stock) : null;
  const trimmedName = String(name).trim();
  const trimmedDesc = String(description).trim();
  if (trimmedName.length < 3 || trimmedName.length > 100) return res.status(400).json({ message: 'Nombre debe tener 3 a 100 caracteres' });
  if (trimmedDesc.length < 10 || trimmedDesc.length > 2000) return res.status(400).json({ message: 'Descripción debe tener 10 a 2000 caracteres' });

  const columns = ["name","description","price","seller_id","status"];
  const placeholders = ["$1","$2","$3","$4","$5"];
  const values = [trimmedName, trimmedDesc, numericPrice, sellerId, 'published'];
  let idx = placeholders.length + 1;
  if (category) { columns.push('category'); placeholders.push(`$${idx}`); values.push(String(category).trim()); idx+=1; }
  if (imageUrl) { const v = String(imageUrl).trim(); if (!/^https?:\/\//i.test(v)) return res.status(400).json({ message: 'URL de imagen inválida' }); columns.push('thumbnail_url'); placeholders.push(`$${idx}`); values.push(v); idx+=1; }
  if (numericDeliveryTime !== null && Number.isFinite(numericDeliveryTime)) { columns.push('delivery_time_hours'); placeholders.push(`$${idx}`); values.push(numericDeliveryTime); idx+=1; }
  if (numericStock !== null && Number.isFinite(numericStock)) { columns.push('stock'); placeholders.push(`$${idx}`); values.push(Math.max(0, Math.floor(numericStock))); idx+=1; }

  // Imagen por archivo o dataURL si no se envió URL remota válida arriba
  try {
    if (!columns.includes('thumbnail_url')) {
      if (req.file && req.file.path) {
        columns.push('thumbnail_url'); placeholders.push(`$${idx}`); values.push(buildPublicUrl(req.file.path)); idx+=1;
      } else if (imageUrl && String(imageUrl).startsWith('data:')) {
        const saved = saveDataUrl(imageUrl);
        if (saved) { columns.push('thumbnail_url'); placeholders.push(`$${idx}`); values.push(saved); idx+=1; }
      }
    }
  } catch {}

  const insertP = `INSERT INTO products (${columns.join(',')}) VALUES (${placeholders.join(',')}) RETURNING id,name,description,price,COALESCE(category,'General') AS category,COALESCE(thumbnail_url,'') AS image_url,COALESCE(delivery_time_hours,0) AS delivery_time_hours,COALESCE(stock,0) AS stock,status,listing_id,seller_id,created_at`;
  try {
    const { rows } = await pool.query(insertP, values);
    let r = rows[0];
    if (!r.listing_id) {
      const insL = await pool.query(`INSERT INTO listings (seller_id,title,description,price_clp,stock,is_active) VALUES ($1,$2,$3,$4,$5,true) RETURNING id`, [sellerId, r.name, r.description, r.price, r.stock]);
      const listingId = insL.rows[0].id;
      await pool.query('UPDATE products SET listing_id=$1 WHERE id=$2', [listingId, r.id]);
      r.listing_id = listingId;
    }
    return res.status(201).json({
      id: r.id, name: r.name, description: r.description, price: r.price, category: r.category,
      imageUrl: r.image_url, deliveryTimeHours: r.delivery_time_hours, stock: r.stock, status: r.status,
      listingId: r.listing_id, sellerId: r.seller_id, createdAt: r.created_at,
    });
  } catch (e) {
    console.error('Error al crear producto', e);
    return res.status(500).json({ message: 'Error al crear producto' });
  }
};

export const updateProduct = async (req, res) => {
  const { id } = req.params;
  const actor = req.user || {};
  const { name, description, price, category, imageUrl, deliveryTimeHours, stock, status } = req.body || {};

  const sets = [];
  const values = [];
  let i = 1;
  if (name !== undefined) { sets.push(`name = $${i}`); values.push(String(name).trim()); i+=1; }
  if (description !== undefined) { sets.push(`description = $${i}`); values.push(String(description).trim()); i+=1; }
  if (price !== undefined) { const n = Number(price); if (!Number.isFinite(n) || n<=0 || n>10000000) return res.status(400).json({ message: 'Precio inválido' }); sets.push(`price = $${i}`); values.push(n); i+=1; }
  if (category !== undefined) { sets.push(`category = $${i}`); values.push(category ? String(category).trim() : null); i+=1; }
  if (req.file && req.file.path) {
    sets.push(`thumbnail_url = $${i}`); values.push(buildPublicUrl(req.file.path)); i+=1;
  } else if (imageUrl !== undefined) {
    if (imageUrl && String(imageUrl).startsWith('data:')) {
      const saved = saveDataUrl(imageUrl);
      sets.push(`thumbnail_url = $${i}`); values.push(saved); i+=1;
    } else {
      sets.push(`thumbnail_url = $${i}`); values.push(imageUrl ? String(imageUrl).trim() : null); i+=1;
    }
  }
  if (deliveryTimeHours !== undefined) { const d = Number(deliveryTimeHours); sets.push(`delivery_time_hours = $${i}`); values.push(Number.isFinite(d) ? d : null); i+=1; }
  if (stock !== undefined) { const s = Math.max(0, Math.floor(Number(stock)||0)); sets.push(`stock = $${i}`); values.push(s); i+=1; }
  if (status !== undefined) { sets.push(`status = $${i}`); values.push(String(status)); i+=1; }
  if (sets.length===0) return res.status(400).json({ message: 'Sin cambios' });

  try {
    const { rows: found } = await pool.query('SELECT seller_id, listing_id FROM products WHERE id=$1', [id]);
    if (found.length===0) return res.status(404).json({ message: 'Producto no encontrado' });
    const ownerId = found[0].seller_id;
    const listingId = found[0].listing_id;
    const isOwner = actor && actor.id && ownerId && String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === 'admin' || actor.isSuperadmin);
    if (!isOwner && !isAdmin) return res.status(403).json({ message: 'No autorizado' });

    const { rows } = await pool.query(`UPDATE products SET ${sets.join(', ')} WHERE id = $${i} RETURNING id, name, description, price, COALESCE(category,'General') AS category, COALESCE(thumbnail_url,'') AS image_url, COALESCE(delivery_time_hours,0) AS delivery_time_hours, COALESCE(stock,0) AS stock, COALESCE(status,'published') AS status, listing_id, seller_id, created_at`, [...values, id]);
    const r = rows[0];
    // Sync listing
    if (listingId) {
      const u = [];
      const uv = [];
      let j=1;
      if (price !== undefined) { u.push(`price_clp=$${j}`); uv.push(Number(price)); j+=1; }
      if (stock !== undefined) { u.push(`stock=$${j}`); uv.push(Math.max(0, Math.floor(Number(stock)||0))); j+=1; }
      if (status !== undefined) { u.push(`is_active=$${j}`); uv.push(String(status)==='published'); j+=1; }
      if (name !== undefined) { u.push(`title=$${j}`); uv.push(String(name).trim()); j+=1; }
      if (description !== undefined) { u.push(`description=$${j}`); uv.push(String(description).trim()); j+=1; }
      if (u.length) await pool.query(`UPDATE listings SET ${u.join(', ')} WHERE id = $${j}`, [...uv, listingId]);
    }
    return res.json({ id: r.id, name: r.name, description: r.description, price: r.price, category: r.category, imageUrl: r.image_url, deliveryTimeHours: r.delivery_time_hours, stock: r.stock, status: r.status, listingId: r.listing_id, sellerId: r.seller_id, createdAt: r.created_at });
  } catch (e) {
    console.error('Error al actualizar producto', e);
    return res.status(500).json({ message: 'Error al actualizar producto' });
  }
};

export const deleteProduct = async (req, res) => {
  const { id } = req.params;
  const actor = req.user || {};
  try {
    const { rows: found } = await pool.query('SELECT seller_id FROM products WHERE id=$1', [id]);
    if (found.length===0) return res.status(404).json({ message: 'Producto no encontrado' });
    const ownerId = found[0].seller_id;
    const isOwner = actor && actor.id && ownerId && String(actor.id) === String(ownerId);
    const isAdmin = actor && (actor.role === 'admin' || actor.isSuperadmin);
    if (!isOwner && !isAdmin) return res.status(403).json({ message: 'No autorizado' });
    await pool.query('DELETE FROM products WHERE id=$1', [id]);
    return res.json({ ok: true });
  } catch (e) {
    console.error('Error al eliminar producto', e);
    return res.status(500).json({ message: 'Error al eliminar producto' });
  }
};

