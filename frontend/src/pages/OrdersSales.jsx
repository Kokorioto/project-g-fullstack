import React, { useEffect, useMemo, useState } from "react";
import { listMySales, deliverOrder } from "../services/api";

const API_ORIGIN = (() => {
  try {
    return new URL(import.meta.env.VITE_API_URL || "http://localhost:3001/api").origin;
  } catch {
    return "http://localhost:3001";
  }
})();

const resolveImage = (raw) => {
  if (!raw) return "https://source.unsplash.com/featured/160x160?marketplace";
  if (raw.startsWith("/uploads")) return `${API_ORIGIN}${raw}`;
  return raw;
};

export default function OrdersSales() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const fmt = useMemo(
    () => (n) =>
      Number(n || 0).toLocaleString("es-CL", {
        style: "currency",
        currency: "CLP",
        minimumFractionDigits: 0,
      }),
    []
  );

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await listMySales();
      setItems(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const deliver = async (id) => {
    const note = window.prompt(
      "Ingresa una nota breve para el comprador (para adjuntar archivos visita el detalle de la orden):",
      ""
    );
    if (!note) return;
    await deliverOrder(id, { note });
    await load();
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Mis ventas</h1>
      {loading && <p className="text-slate-500">Cargando...</p>}
      {!loading && items.length === 0 && <p className="text-slate-500">Sin órdenes</p>}
      <div className="space-y-3">
        {items.map((o) => {
          const amount = o.total_clp ?? o.unit_price_clp ?? 0;
          const title = o.listing_title || "Publicación";
          const image = resolveImage(o.listing_image_url);
          return (
            <div key={o.id} className="bg-white border rounded p-3 flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <img src={image} alt={title} className="w-14 h-14 rounded object-cover border" />
                <div>
                  <div className="text-sm font-medium">
                    Orden #{o.id} · {fmt(amount)} · {o.status}
                  </div>
                  <div className="text-xs text-slate-500 line-clamp-2">{title}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <a href={`/orden/${o.id}`} className="px-3 py-1 rounded border text-xs inline-flex items-center">
                  Ver detalle
                </a>
                {o.status === "PAID_HELD" && (
                  <button
                    type="button"
                    className="px-3 py-1 rounded bg-indigo-600 text-white text-xs"
                    onClick={() => deliver(o.id)}
                  >
                    Entregar
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
