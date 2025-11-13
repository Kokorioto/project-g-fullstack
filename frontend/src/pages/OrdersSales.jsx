import React, { useEffect, useState } from 'react';
import { listMySales, deliverOrder } from '../services/api';

export default function OrdersSales() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await listMySales();
      setItems(Array.isArray(data) ? data : []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const deliver = async (id) => {
    const license = window.prompt('Entrega (licencia/texto/url):', 'XXXX-YYYY');
    await deliverOrder(id, { license });
    await load();
  };

  const fmt = (n) => Number(n||0).toLocaleString('es-CL', { style:'currency', currency:'CLP', minimumFractionDigits:0 });

  return (
    <div className="max-w-4xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Mis ventas</h1>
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
              <a href={`/orden/${o.id}`} className="px-3 py-1 rounded border text-xs inline-flex items-center">Ver chat</a>
              {o.status === 'PAID_HELD' && (
                <button className="px-3 py-1 rounded bg-indigo-600 text-white text-xs" onClick={() => deliver(o.id)}>Entregar</button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
