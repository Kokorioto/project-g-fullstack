import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { listMyOrders, webpayInit, confirmOrder, disputeOrder } from "../services/api";
import { navigateToWebpay } from "../utils/payments";
import Card, { CardBody } from "../components/ui/Card";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";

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

const statusLabel = (s) => {
  switch (s) {
    case "CREATED":
      return "Creada";
    case "PAYMENT_PENDING":
      return "Pago pendiente";
    case "PAID_HELD":
      return "Pago retenido";
    case "DELIVERY_IN_PROGRESS":
      return "Entrega en curso";
    case "DELIVERED_BY_SELLER":
      return "Entregado por vendedor";
    case "CONFIRMED_BY_BUYER":
      return "Confirmado por comprador";
    case "RELEASED":
      return "Pago liberado";
    case "DISPUTED":
      return "En disputa";
    case "REFUNDED":
      return "Reembolsado";
    case "CANCELLED":
      return "Cancelada";
    default:
      return s;
  }
};

const statusTone = (s) => {
  switch (s) {
    case "PAYMENT_PENDING":
    case "PAID_HELD":
      return "warning";
    case "DISPUTED":
    case "REFUNDED":
    case "CANCELLED":
      return "danger";
    case "CONFIRMED_BY_BUYER":
    case "RELEASED":
      return "success";
    default:
      return "neutral";
  }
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
    <div className="mx-auto max-w-5xl space-y-4 px-4 py-8">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold text-slate-900">Mis compras</h1>
        {loading && <span className="text-sm text-slate-500">Cargando…</span>}
      </div>

      {!loading && items.length === 0 && (
        <Card>
          <CardBody className="text-sm text-slate-500">No tienes órdenes todavía.</CardBody>
        </Card>
      )}

      <div className="space-y-3">
        {items.map((o) => {
          const amount = o.total_clp ?? o.unit_price_clp ?? 0;
          const title = o.listing_title || "Publicación";
          const image = resolveImage(o.listing_image_url);
          return (
            <Card key={o.id}>
              <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <img src={image} alt={title} className="h-16 w-16 rounded border object-cover" />
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                      <span>Orden #{o.id}</span>
                      <Badge variant={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                      {/* INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA */}
                      {o.auction_id && <Badge variant="secondary">Subasta</Badge>}
                      {/* FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA */}
                    </div>
                    {/* INICIO CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA */}
                    {o.auction_id && (
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-indigo-600">
                        Compra ganada en subasta
                      </p>
                    )}
                    {/* FIN CAMBIO INTEGRACION SUBASTA -> COMPRA/VENTA */}
                    <p className="text-xs text-slate-500 line-clamp-2">{title}</p>
                    <p className="text-sm font-semibold text-slate-800">{fmt(amount)}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => navigate(`/orden/${o.id}`)}>
                    Ver detalle
                  </Button>
                  {o.status === "CREATED" && (
                    <Button size="sm" onClick={() => startPayment(o.id)}>
                      Pagar
                    </Button>
                  )}
                  {o.status === "DELIVERED_BY_SELLER" && (
                    <Button size="sm" variant="success" onClick={() => confirm(o.id)}>
                      Confirmar
                    </Button>
                  )}
                  {["PAID_HELD", "DELIVERED_BY_SELLER"].includes(o.status) && (
                    <Button size="sm" variant="danger" onClick={() => dispute(o.id)}>
                      Disputar
                    </Button>
                  )}
                </div>
              </CardBody>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
