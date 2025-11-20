import React, { useEffect, useMemo, useState } from "react";
import { listMyOrders, webpayInit, confirmOrder, disputeOrder } from "../services/api";
import { useNavigate } from "react-router-dom";
import { navigateToWebpay } from "../utils/payments";

const API_ORIGIN = (() => {
  try {
    return new URL(import.meta.env.VITE_API_URL || "http://localhost:3001/api").origin;
  } catch {
    return "http://localhost:3001";
  }
})();

const resolveImage = (raw) => {
  if (!raw) return "https://source.unsplash.com/featured/160x160?gaming";
  if (raw.startsWith("/uploads")) return `${API_ORIGIN}${raw}`;
  return raw;
};

export default function OrdersMine() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();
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
      const { data } = await listMyOrders();
      setItems(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const startPayment = async (id) => {
    const { data } = await webpayInit(id, { "Idempotency-Key": `mi-${Date.now()}` });
    navigateToWebpay(navigate, { orderId: id, token: data.token, url: data.url });
  };

  const confirm = async (id) => {
    await confirmOrder(id);
    await load();
  };
  const dispute = async (id) => {
    const reason = window.prompt("Motivo de disputa:", "sin_detalle") || "sin_detalle";
    await disputeOrder(id, { reason });
    await load();
  };

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Mis compras</h1>
      {loading && <p className="text-slate-500">Cargando…</p>}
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
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="px-3 py-1 rounded border text-xs"
                  onClick={() => navigate(`/orden/${o.id}`)}
                >
                  Ver chat
                </button>
                {o.status === "CREATED" && (
                  <button
                    type="button"
                    className="px-3 py-1 rounded bg-indigo-600 text-white text-xs"
                    onClick={() => startPayment(o.id)}
                  >
                    Pagar
                  </button>
                )}
                {o.status === "DELIVERED_BY_SELLER" && (
                  <button
                    type="button"
                    className="px-3 py-1 rounded bg-emerald-600 text-white text-xs"
                    onClick={() => confirm(o.id)}
                  >
                    Confirmar
                  </button>
                )}
                {["PAID_HELD", "DELIVERED_BY_SELLER"].includes(o.status) && (
                  <button
                    type="button"
                    className="px-3 py-1 rounded bg-amber-600 text-white text-xs"
                    onClick={() => dispute(o.id)}
                  >
                    Disputar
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
