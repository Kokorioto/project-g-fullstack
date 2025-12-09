const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

// Texto amigable en español para la última conexión (sin depender de libs externas)
export function formatLastSeen(lastSeenAt) {
  if (!lastSeenAt) return "Última conexión: hace mucho";
  const ts = new Date(lastSeenAt).getTime();
  if (Number.isNaN(ts)) return "Última conexión desconocida";
  const diff = Math.max(0, Date.now() - ts);
  const minutes = Math.floor(diff / MINUTE_MS);
  const hours = Math.floor(diff / HOUR_MS);
  const days = Math.floor(diff / DAY_MS);

  if (minutes < 60) {
    const value = Math.max(1, minutes);
    return `Última conexión: hace ${value} minuto${value === 1 ? "" : "s"}`;
  }
  if (hours < 24) {
    return `Última conexión: hace ${hours} hora${hours === 1 ? "" : "s"}`;
  }
  if (days === 1) return "Última conexión: ayer";
  if (days <= 7) return `Última conexión: hace ${days} días`;
  return "Última conexión: hace mucho";
}

export default formatLastSeen;
