import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listNotifications, markNotificationRead } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { formatNotificationMessage, getNotificationLink } from '../utils/notifications.js';

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [initialized, setInitialized] = useState(false);
  const panelRef = useRef(null);
  const navigate = useNavigate();
  const { user } = useAuth();

  const unreadCount = useMemo(() => items.filter((n) => !n.read_at).length, [items]);

  const fetchNotifications = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await listNotifications();
      setItems(Array.isArray(data) ? data : []);
      setInitialized(true);
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudieron cargar las notificaciones');
    } finally {
      setLoading(false);
    }
  };

  const toggle = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && !initialized) {
        fetchNotifications();
      }
      return next;
    });
  };

  useEffect(() => {
    const handler = (ev) => {
      if (panelRef.current && !panelRef.current.contains(ev.target)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handler);
    return () => window.removeEventListener('mousedown', handler);
  }, []);

  const markRead = async (id) => {
    try {
      await markNotificationRead(id);
      setItems((prev) =>
        prev.map((item) => (item.id === id ? { ...item, read_at: new Date().toISOString() } : item))
      );
    } catch {
      /* ignore */
    }
  };

  const openNotification = async (notification) => {
    const link = getNotificationLink(notification, user);
    if (!link) return;
    try {
      if (!notification.read_at) {
        await markNotificationRead(notification.id);
        setItems((prev) =>
          prev.map((item) =>
            item.id === notification.id ? { ...item, read_at: new Date().toISOString() } : item
          )
        );
      }
    } catch {
      /* ignore */
    }
    setOpen(false);
    navigate(link);
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={toggle}
        className="relative inline-flex items-center justify-center rounded-lg p-2 text-slate-200 hover:text-white hover:bg-white/10 focus-visible:outline-none"
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14 10V6.5a4.5 4.5 0 10-9 0V10a2 2 0 01-.586 1.414l-.828.828A1 1 0 004 13.5h12a1 1 0 00.707-1.707l-.828-.828A2 2 0 0115 10z"
          />
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 17a2 2 0 004 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 inline-flex h-4 min-w-[1.25rem] items-center justify-center rounded-full bg-rose-500 px-1 text-[0.65rem] font-semibold text-white">
            {unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl">
          <div className="p-3 border-b border-slate-100 text-sm font-semibold text-slate-800">Notificaciones</div>
          <div className="max-h-80 overflow-y-auto p-3 space-y-3 text-sm">
            {loading && <div className="text-slate-500 text-sm">Cargando...</div>}
            {error && <div className="text-rose-600 text-sm">{error}</div>}
            {!loading && !error && items.length === 0 && (
              <div className="text-slate-500 text-xs">No tienes notificaciones.</div>
            )}
            {!loading &&
              !error &&
              items.map((n) => {
                const link = getNotificationLink(n, user);
                return (
                  <div
                    key={n.id}
                    className={`rounded border px-3 py-2 ${
                      n.read_at ? 'border-slate-100 bg-slate-50' : 'border-indigo-100 bg-indigo-50'
                    }`}
                  >
                    <button
                      type="button"
                      disabled={!link}
                      onClick={() => openNotification(n)}
                      className={`w-full text-left ${
                        link ? 'text-slate-800 hover:text-indigo-700' : 'text-slate-400 cursor-default'
                      }`}
                    >
                      <div className="font-medium">{formatNotificationMessage(n)}</div>
                      {n.payload?.order_id && (
                        <div className="text-xs text-slate-500">Orden #{n.payload.order_id}</div>
                      )}
                    </button>
                    <div className="mt-2 text-right">
                      {!n.read_at && (
                        <button
                          type="button"
                          onClick={() => markRead(n.id)}
                          className="text-xs font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          Marcar como leída
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}
    </div>
  );
}
