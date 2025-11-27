import React, { useEffect, useState } from 'react';
import { createBuyOrder, listBuyOrders, listMyBuyOrders, cancelBuyOrder } from '../services/api';

export default function BuyOrders() {
  const [form, setForm] = useState({ game: '', item_name: '', description: '', target_price: '' });
  const [filters, setFilters] = useState({ game: '' });
  const [orders, setOrders] = useState([]);
  const [mine, setMine] = useState([]);
  const [loading, setLoading] = useState(true);
  const [mineLoading, setMineLoading] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const params = {};
      if (filters.game) params.game = filters.game;
      const { data } = await listBuyOrders(params);
      setOrders(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  const loadMine = async () => {
    setMineLoading(true);
    try {
      const { data } = await listMyBuyOrders();
      setMine(Array.isArray(data) ? data : []);
    } finally {
      setMineLoading(false);
    }
  };

  useEffect(() => { loadAll(); }, [filters]);
  useEffect(() => { loadMine(); }, []);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!form.game || !form.item_name) return;
    await createBuyOrder({
      game: form.game,
      item_name: form.item_name,
      description: form.description,
      target_price: form.target_price || null,
    });
    setForm({ game: '', item_name: '', description: '', target_price: '' });
    await Promise.all([loadAll(), loadMine()]);
  };

  const cancel = async (id) => {
    await cancelBuyOrder(id);
    await Promise.all([loadAll(), loadMine()]);
  };

  const fmt = (n) => {
    if (n == null) return 'Sin oferta';
    return Number(n).toLocaleString('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 });
  };

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-8">
      <h1 className="text-2xl font-semibold">?rdenes de compra</h1>

      <form onSubmit={onSubmit} className="border border-slate-200 rounded p-4 grid gap-3 sm:grid-cols-2 bg-white">
        <div className="sm:col-span-2 font-medium text-slate-700">Publicar nueva orden</div>
        <input
          type="text"
          placeholder="Juego"
          value={form.game}
          onChange={(e)=>setForm((prev)=>({ ...prev, game: e.target.value }))}
          className="border rounded px-3 py-2 text-sm"
          required
        />
        <input
          type="text"
          placeholder="Ítem buscado"
          value={form.item_name}
          onChange={(e)=>setForm((prev)=>({ ...prev, item_name: e.target.value }))}
          className="border rounded px-3 py-2 text-sm"
          required
        />
        <textarea
          placeholder="Descripción (opcional)"
          value={form.description}
          onChange={(e)=>setForm((prev)=>({ ...prev, description: e.target.value }))}
          className="border rounded px-3 py-2 text-sm sm:col-span-2"
          rows={2}
        />
        <input
          type="number"
          min="0"
          placeholder="Precio objetivo (CLP)"
          value={form.target_price}
          onChange={(e)=>setForm((prev)=>({ ...prev, target_price: e.target.value }))}
          className="border rounded px-3 py-2 text-sm"
        />
        <div className="sm:col-span-2 flex justify-end">
          <button type="submit" className="px-4 py-2 rounded bg-indigo-600 text-white text-sm">Crear orden</button>
        </div>
      </form>

      <div className="border border-slate-200 rounded p-4 bg-white space-y-3">
        <div className="flex items-center justify-between">
        <div className="font-medium text-slate-700">?rdenes activas</div>
          <input
            type="text"
            placeholder="Filtrar por juego"
            value={filters.game}
            onChange={(e)=>setFilters({ game: e.target.value })}
            className="border rounded px-3 py-1 text-sm"
          />
        </div>
        {loading ? (
          <div className="text-slate-500 text-sm">Cargando...</div>
        ) : orders.length === 0 ? (
          <div className="text-slate-500 text-sm">Sin órdenes abiertas.</div>
        ) : (
          <div className="divide-y">
            {orders.map((o)=>(
              <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-800">{o.game} · {o.item_name}</div>
                  <div className="text-sm text-slate-500">{o.description || 'Sin descripción'}</div>
                </div>
                <div className="text-sm font-medium">{fmt(o.target_price)}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="border border-slate-200 rounded p-4 bg-white space-y-3">
        <div className="font-medium text-slate-700">Mis órdenes</div>
        {mineLoading ? (
          <div className="text-slate-500 text-sm">Cargando...</div>
        ) : mine.length === 0 ? (
          <div className="text-slate-500 text-sm">Aún no publicas órdenes de compra.</div>
        ) : (
          <div className="space-y-2">
            {mine.map((o)=>(
              <div key={o.id} className="border rounded p-3 text-sm flex flex-col gap-2">
                <div className="flex justify-between">
                  <span className="font-semibold">{o.game} · {o.item_name}</span>
                  <span className="text-slate-500">{o.status}</span>
                </div>
                <div>{o.description || 'Sin descripción'}</div>
                <div className="text-slate-500">{fmt(o.target_price)}</div>
                {o.status === 'OPEN' && (
                  <div className="flex justify-end">
                    <button className="px-3 py-1 rounded bg-slate-800 text-white text-xs" onClick={()=>cancel(o.id)}>Cancelar</button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
