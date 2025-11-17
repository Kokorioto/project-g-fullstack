import React, { useEffect, useState } from 'react';
import { listMyOrders, createWebpayTransaction, confirmOrder, disputeOrder } from '../services/api';
import { useNavigate } from 'react-router-dom';
import { redirectToWebpay } from '../utils/webpay';

export default function OrdersMine() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await listMyOrders();
      setItems(Array.isArray(data) ? data : []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const resolveAmount = (order) => {
    if (!order) return 0;
    if (order.total_clp != null) return Math.round(Number(order.total_clp));
    if (order.amount_clp != null) return Math.round(Number(order.amount_clp));
    const unit = Number(order.unit_price_clp || order.price_clp || 0);
    const qty = Number(order.quantity || 1);
    return Math.round(unit * qty);
  };

  const startPayment = async (id) => {
    try {
      const order = items.find((o) => String(o.id) === String(id));
      const amount = resolveAmount(order);
      const buyOrder = `PG-${id}-${Date.now()}`;
      const sessionId = `${id}-${Date.now()}`;
      const headers = { 'Idempotency-Key': `mi-${Date.now()}` };
      const { data } = await createWebpayTransaction(
        { order_id: id, amount, buyOrder, sessionId },
        headers
      );
      redirectToWebpay(data.url, data.token);
    } catch (error) {
      alert('No se pudo iniciar el pago');
    }
  };

  const confirm = async (id) => { await confirmOrder(id); await load(); };
  const dispute = async (id) => {
    const reason = window.prompt('Motivo de disputa:', 'sin_detalle') || 'sin_detalle';
    await disputeOrder(id, { reason });
    await load();
  };

  const fmt = (n) => Number(n||0).toLocaleString('es-CL', { style:'currency', currency:'CLP', minimumFractionDigits:0 });

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Mis compras</h1>
      {loading && <p className="text-slate-500">Cargando…</p>}
      {!loading && items.length === 0 && <p className="text-slate-500">Sin órdenes</p>}
      <div className="space-y-3">
        {items.map(o => (
          <div key={o.id} className="bg-white border rounded p-3 flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">Orden #{o.id} — {fmt(o.amount_clp)} — {o.status}</div>
              <div className="text-xs text-slate-500">Producto #{o.product_id}</div>
            </div>
            <div className="flex gap-2">
              <button className="px-3 py-1 rounded border text-xs" onClick={()=> navigate(`/orden/${o.id}`)}>Ver chat</button>
              {o.status === 'CREATED' && (
                <button className="px-3 py-1 rounded bg-indigo-600 text-white text-xs" onClick={() => startPayment(o.id)}>Pagar</button>
              )}
              {o.status === 'DELIVERED_BY_SELLER' && (
                <button className="px-3 py-1 rounded bg-emerald-600 text-white text-xs" onClick={() => confirm(o.id)}>Confirmar</button>
              )}
              {['PAID_HELD','DELIVERED_BY_SELLER'].includes(o.status) && (
                <button className="px-3 py-1 rounded bg-amber-600 text-white text-xs" onClick={() => dispute(o.id)}>Disputar</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
