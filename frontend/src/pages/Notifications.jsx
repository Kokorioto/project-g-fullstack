import React, { useEffect, useState } from 'react';
import { listNotifications, markNotificationRead } from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await listNotifications();
      setItems(Array.isArray(data) ? data : []);
    } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const markRead = async (id) => {
    await markNotificationRead(id);
    await load();
  };

  const fmt = (n) => {
    const t = n.type;
    const p = n.payload || {};
    if (t === 'ORDER_CREATE') return 'Tienes una nueva orden de venta';
    if (t === 'ORDER_DELIVER') return 'El vendedor indicó entrega en tu orden';
    if (t === 'ORDER_CONFIRM') return 'El comprador confirmó recepción';
    if (t === 'ORDER_MESSAGE') return 'Tienes un nuevo mensaje';
    return t;
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Notificaciones</h1>
      {loading && <p className="text-slate-500">Cargando...</p>}
      {!loading && items.length === 0 && <p className="text-slate-500">Sin notificaciones</p>}
      <div className="space-y-3">
        {items.map(n => (
          <div key={n.id} className="bg-white border border-slate-200 p-3 rounded flex items-center justify-between">
            <div>
              <div className="text-sm font-medium">{fmt(n)}</div>
              <div className="text-xs text-slate-500">{n.payload && n.payload.order_id ? `Orden #${n.payload.order_id}` : ''}</div>
              {n.read_at ? <div className="text-xs text-green-600">Leída</div> : <div className="text-xs text-amber-600">No leída</div>}
            </div>
            {!n.read_at && (
              <button onClick={()=>markRead(n.id)} className="px-3 py-1 rounded bg-indigo-600 text-white text-xs">Marcar leída</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
