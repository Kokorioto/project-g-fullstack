import { pool } from "../config/db.js";

const DEFAULT_PAGE_SIZE = 24;
const MAX_PAGE_SIZE = 48;

const parseNumber = (value) => {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
};

const normaliseCategories = (rawCategories) => {
  if (!rawCategories) return [];
  if (Array.isArray(rawCategories)) {
    return rawCategories
      .flatMap((value) => `${value}`.split(","))
      .map((value) => value.trim())
      .filter(Boolean);
  }
  return `${rawCategories}`
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
};

export const listProducts = async (req, res) => {
  const {
    search,
    categories: rawCategories,
    minPrice: rawMinPrice,
    maxPrice: rawMaxPrice,
    sort = "newest",
    limit: rawLimit,
    page: rawPage,
  } = req.query;

  const limit = Math.max(
    1,
    Math.min(parseNumber(rawLimit) || DEFAULT_PAGE_SIZE, MAX_PAGE_SIZE)
  );
  const page = Math.max(parseNumber(rawPage) || 1, 1);
  const offset = (page - 1) * limit;

  const minPrice = parseNumber(rawMinPrice);
  const maxPrice = parseNumber(rawMaxPrice);
  const categories = normaliseCategories(rawCategories);

  const filters = [];
  const values = [];
  let index = 1;

  if (search) {
    filters.push(
      `(LOWER(p.name) LIKE $${index} OR LOWER(p.description) LIKE $${index})`
    );
    values.push(`%${search.toLowerCase()}%`);
    index += 1;
  }

  if (categories.length > 0) {
    const categoryComparisons = categories.map((_, categoryIndex) => {
      const currentIndex = index + categoryIndex;
      return `LOWER(p.category) = LOWER($${currentIndex})`;
    });
    filters.push(`(${categoryComparisons.join(" OR ")})`);
    values.push(...categories);
    index += categories.length;
  }

  if (minPrice !== undefined) {
    filters.push(`p.price >= $${index}`);
    values.push(minPrice);
    index += 1;
  }

  if (maxPrice !== undefined) {
    filters.push(`p.price <= $${index}`);
    values.push(maxPrice);
    index += 1;
  }

  filters.push(`COALESCE(p.status, 'published') = 'published'`);

  const whereClause = filters.length > 0 ? `WHERE ${filters.join(" AND ")}` : "";

  let orderClause = "ORDER BY p.created_at DESC NULLS LAST, p.id DESC";

  switch (sort) {
    case "price_asc":
      orderClause = "ORDER BY p.price ASC NULLS LAST, p.created_at DESC";
      break;
    case "price_desc":
      orderClause = "ORDER BY p.price DESC NULLS LAST, p.created_at DESC";
      break;
    case "name":
      orderClause = "ORDER BY p.name ASC, p.created_at DESC";
      break;
    default:
      break;
  }

  const query = `
    SELECT
      p.id,
      p.name,
      p.description,
      p.price,
      COALESCE(p.category, 'General') AS category,
      COALESCE(p.thumbnail_url, p.image_url, '') AS image_url,
      COALESCE(p.delivery_time_hours, 0) AS delivery_time_hours,
      COALESCE(p.stock, 0) AS stock,
      COALESCE(p.status, 'published') AS status,
      p.created_at,
      p.seller_id,
      COUNT(*) OVER() AS total_items
    FROM products p
    ${whereClause}
    ${orderClause}
    LIMIT $${index}
    OFFSET $${index + 1}
  `;

  values.push(limit, offset);

  try {
    const { rows } = await pool.query(query, values);

    const totalItems = rows.length > 0 ? Number(rows[0].total_items) : 0;
    const totalPages = Math.max(1, Math.ceil(totalItems / limit));

    return res.json({
      items: rows.map(
        ({
          total_items: _total,
          image_url,
          delivery_time_hours,
          created_at,
          seller_id,
          status,
          ...rest
        }) => ({
          ...rest,
          imageUrl: image_url,
          deliveryTimeHours: delivery_time_hours,
          createdAt: created_at,
          sellerId: seller_id,
          status,
        })
      ),
      meta: {
        page,
        limit,
        totalItems,
        totalPages,
        hasMore: page < totalPages,
      },
    });
  } catch (error) {
    console.error("Error al obtener productos", error);
    return res.status(500).json({ message: "Error al obtener productos" });
  }
};

export const getProductById = async (req, res) => {
  const { id } = req.params;
  if (!id) {
    return res.status(400).json({ message: "Identificador de producto requerido" });
  }

  try {
    const { rows } = await pool.query(
      `
        SELECT
          p.id,
          p.name,
          p.description,
          p.price,
          COALESCE(p.category, 'General') AS category,
          COALESCE(p.thumbnail_url, p.image_url, '') AS image_url,
          COALESCE(p.delivery_time_hours, 0) AS delivery_time_hours,
          COALESCE(p.stock, 0) AS stock,
          COALESCE(p.status, 'published') AS status,
          p.created_at,
          p.seller_id
        FROM products p
        WHERE p.id = $1
      `,
      [id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Producto no encontrado" });
    }

    const {
      image_url,
      delivery_time_hours,
      created_at,
      seller_id,
      status,
      ...product
    } = rows[0];
    return res.json({
      ...product,
      imageUrl: image_url,
      deliveryTimeHours: delivery_time_hours,
      createdAt: created_at,
      sellerId: seller_id,
      status,
    });
  } catch (error) {
    console.error("Error al obtener producto", error);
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
  } = req.body;
  const sellerId = req.user?.id;

  if (!sellerId) {
    return res.status(401).json({ message: "Usuario no autenticado" });
  }

  if (!name || !description || price === undefined || price === null) {
    return res.status(400).json({ message: "Nombre, descripción y precio son obligatorios" });
  }

  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice <= 0) {
    return res.status(400).json({ message: "Precio inválido" });
  }

  const numericDeliveryTime = deliveryTimeHours ? Number(deliveryTimeHours) : null;
  const numericStock = stock ? Number(stock) : null;

  const columns = [
    "name",
    "description",
    "price",
    "seller_id",
    "status",
  ];
  const placeholders = ["$1", "$2", "$3", "$4", "$5"];
  const values = [
    name.trim(),
    description.trim(),
    numericPrice,
    sellerId,
    "published",
  ];

  let parameterIndex = placeholders.length + 1;

  if (category) {
    columns.push("category");
    placeholders.push(`$${parameterIndex}`);
    values.push(category.trim());
    parameterIndex += 1;
  }

  if (imageUrl) {
    columns.push("thumbnail_url");
    placeholders.push(`$${parameterIndex}`);
    values.push(imageUrl.trim());
    parameterIndex += 1;
  }

  if (numericDeliveryTime !== null && Number.isFinite(numericDeliveryTime)) {
    columns.push("delivery_time_hours");
    placeholders.push(`$${parameterIndex}`);
    values.push(numericDeliveryTime);
    parameterIndex += 1;
  }

  if (numericStock !== null && Number.isFinite(numericStock)) {
    columns.push("stock");
    placeholders.push(`$${parameterIndex}`);
    values.push(Math.max(0, Math.floor(numericStock)));
    parameterIndex += 1;
  }

  const query = `
    INSERT INTO products (${columns.join(", ")})
    VALUES (${placeholders.join(", ")})
    RETURNING
      id,
      name,
      description,
      price,
      COALESCE(category, 'General') AS category,
      COALESCE(thumbnail_url, '') AS image_url,
      COALESCE(delivery_time_hours, 0) AS delivery_time_hours,
      COALESCE(stock, 0) AS stock,
      status,
      seller_id,
      created_at
  `;

  try {
    const { rows } = await pool.query(query, values);
    const created = rows[0];
    const {
      image_url,
      delivery_time_hours,
      created_at,
      seller_id,
      status,
      ...product
    } = created;
    return res.status(201).json({
      ...product,
      imageUrl: image_url,
      deliveryTimeHours: delivery_time_hours,
      createdAt: created_at,
      sellerId: seller_id,
      status,
    });
  } catch (error) {
    console.error("Error al crear producto", error);
    return res.status(500).json({ message: "Error al crear producto" });
  }
};
