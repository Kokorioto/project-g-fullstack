import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listNotifications, markNotificationRead } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatNotificationMessage, getNotificationLink } from '../utils/notifications.js';

export default function Notifications() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await listNotifications();
      setItems(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id) => {
    await markNotificationRead(id);
    await load();
  };

  const goToTarget = (notification) => {
    const link = getNotificationLink(notification, user);
    if (link) navigate(link);
  };

  return (
    <div className="max-w-3xl mx-auto py-8 px-4">
      <h1 className="text-2xl font-semibold mb-4">Notificaciones</h1>
      {loading && <p className="text-slate-500">Cargando...</p>}
      {!loading && items.length === 0 && <p className="text-slate-500">Sin notificaciones</p>}
      <div className="space-y-3">
        {items.map((n) => {
          const targetLink = getNotificationLink(n, user);
          const payload = n.payload || {};
          const disputeId = payload.dispute_id;
          const disputeStatus = payload.dispute_status;
          const decision = payload.decision;
          return (
            <div
              key={n.id}
              className="bg-white border border-slate-200 p-3 rounded flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="text-sm font-medium text-slate-800">
                  {formatNotificationMessage(n)}
                </div>
                {payload.order_id && (
                  <div className="text-xs text-slate-500">Orden #{payload.order_id}</div>
                )}
                {disputeId && (
                  <div className="text-xs text-slate-500">
                    Disputa #{disputeId}
                    {disputeStatus && ` • Estado: ${disputeStatus}`}
                    {decision && ` • Resultado: ${decision}`}
                  </div>
                )}
                <div
                  className={`text-xs ${
                    n.read_at ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  {n.read_at ? 'Leída' : 'Sin leer'}
                </div>
              </div>
              <div className="flex items-center gap-2">
                {!n.read_at && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="px-3 py-1 rounded bg-indigo-600 text-white text-xs"
                  >
                    Marcar leída
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => goToTarget(n)}
                  disabled={!targetLink}
                  className="px-3 py-1 rounded border border-slate-200 text-xs text-slate-700 disabled:opacity-40"
                >
                  Ver destino
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
