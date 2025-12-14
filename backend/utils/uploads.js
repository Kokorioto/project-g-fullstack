import path from "path";

const uploadsRoot = path.resolve(process.cwd(), "uploads");

/**
 * Convierte una ruta absoluta dentro de /uploads en la ruta pública {/uploads/...}
 */
export function toPublicPath(absolutePath) {
  if (!absolutePath) return null;
  const raw = String(absolutePath);
  if (raw.startsWith("/uploads") || raw.startsWith("uploads/") || raw.startsWith(`uploads${path.sep}`)) {
    const normalized = raw.replace(/\\/g, "/");
    return normalized.startsWith("/") ? normalized : `/${normalized}`;
  }
  const relative = path.relative(uploadsRoot, absolutePath);
  const safeRelative = relative && !relative.startsWith("..") && !path.isAbsolute(relative)
    ? relative
    : path.basename(absolutePath);
  const safe = safeRelative.replace(/\\/g, "/");
  return `/uploads/${safe}`;
}

/**
 * Retorna una URL absoluta basada en PUBLIC_BASE_URL o la petición actual.
 */
export function toPublicUrl(req, absolutePath) {
  const publicPath = toPublicPath(absolutePath);
  if (!publicPath) return null;
  const base =
    process.env.PUBLIC_BASE_URL ||
    (req ? `${req.protocol}://${req.get("host")}` : null);
  if (!base) return publicPath;
  return new URL(publicPath, base).toString();
}

export default { toPublicPath, toPublicUrl };
