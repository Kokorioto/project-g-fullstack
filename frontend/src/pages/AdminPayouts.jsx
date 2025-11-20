import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { adminListPayouts, adminUpdatePayoutStatus } from '../services/api';

const statusOptions = [
  { value: 'pending', label: 'Pendiente' },
  { value: 'in_review', label: 'En revisión' },
  { value: 'paid', label: 'Pagado' },
  { value: 'rejected', label: 'Rechazado' },
];

export default function AdminPayouts() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const canModerate = user && (user.role === 'admin' || user.role === 'moderator' || user.isSuperadmin);
  const isAdmin = user && (user.role === 'admin' || user.isSuperadmin);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await adminListPayouts();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo cargar retiros');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!canModerate) return;
    load();
  }, [canModerate]);

  const updateStatus = async (id, nextStatus) => {
    try {
      await adminUpdatePayoutStatus(id, { status: nextStatus });
      addToast('Estado actualizado', 'success');
      await load();
    } catch (err) {
      addToast(err?.response?.data?.message || 'No se pudo actualizar', 'error');
    }
  };

  if (!canModerate) return <div className="p-6 text-slate-600">No autorizado.</div>;

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Retiros de vendedores</h1>
        <p className="text-sm text-slate-500">
          Revisa las solicitudes pendientes y marca como pagadas cuando completes la transferencia.
        </p>
      </div>
      {loading ? (
        <div className="text-slate-500">Cargando...</div>
      ) : error ? (
        <div className="text-rose-600 text-sm">{error}</div>
      ) : items.length === 0 ? (
        <div className="text-sm text-slate-500">No hay retiros registrados.</div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <div key={item.id} className="border rounded-xl bg-white p-4 text-sm text-slate-600 space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <p className="text-slate-900 font-semibold">{item.seller_name}</p>
                  <p className="text-xs text-slate-500">{new Date(item.created_at).toLocaleString('es-CL')}</p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-semibold text-slate-900">
                    {Number(item.amount_clp || 0).toLocaleString('es-CL', {
                      style: 'currency',
                      currency: 'CLP',
                      minimumFractionDigits: 0,
                    })}
                  </p>
                  <p className="text-xs uppercase font-semibold text-slate-500">{item.status}</p>
                </div>
              </div>
              <div className="grid gap-2 md:grid-cols-2">
                <p>Banco: {item.bank_name || '-'}</p>
                <p>Número: {item.bank_account_number || '-'}</p>
                <p>Titular: {item.bank_account_holder || '-'}</p>
                <p>RUT: {item.bank_rut || '-'}</p>
              </div>
              {item.notes && <p className="text-xs text-slate-500">Notas: {item.notes}</p>}
              {isAdmin && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                  <span className="text-xs text-slate-500">Cambiar estado:</span>
                  <div className="flex flex-wrap gap-2">
                    {statusOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={item.status === opt.value}
                        onClick={() => updateStatus(item.id, opt.value)}
                        className={`px-3 py-1 rounded text-xs font-semibold ${
                          item.status === opt.value
                            ? 'border border-slate-200 text-slate-400'
                            : 'bg-slate-900 text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
