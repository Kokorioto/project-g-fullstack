import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { assignDisputeModerator, listDisputes, resolveDispute } from '../services/api';
import { useToast } from '../context/ToastContext';
import { useAuth } from '../context/AuthContext';

const statusFilters = [
  { value: 'OPEN', label: 'Abiertas' },
  { value: 'ALL', label: 'Todas' },
  { value: 'BUYER_WIN', label: 'Resueltas (comprador)' },
  { value: 'SELLER_WIN', label: 'Resueltas (vendedor)' },
  { value: 'CANCELLED', label: 'Canceladas' },
];

const disputeStatusMeta = {
  OPEN: { label: 'Abierta', classes: 'bg-amber-50 text-amber-800 border-amber-200' },
  BUYER_WIN: { label: 'Resuelta (comprador)', classes: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  SELLER_WIN: { label: 'Resuelta (vendedor)', classes: 'bg-blue-50 text-blue-800 border-blue-200' },
  CANCELLED: { label: 'Cancelada', classes: 'bg-slate-50 text-slate-700 border-slate-200' },
};

const orderStatusLabels = {
  CREATED: 'Creada',
  PAYMENT_PENDING: 'Pago pendiente',
  PAID_HELD: 'Pago retenido',
  DELIVERY_IN_PROGRESS: 'Entrega en curso',
  DELIVERED_BY_SELLER: 'Entregado por vendedor',
  CONFIRMED_BY_BUYER: 'Confirmado por comprador',
  RELEASED: 'Pago liberado',
  DISPUTED: 'En disputa',
  REFUNDED: 'Reembolsado',
  CANCELLED: 'Cancelada',
  FAILED: 'Fallida',
};

const formatDate = (value) => {
  if (!value) return '--';
  try {
    return new Date(value).toLocaleString('es-CL');
  } catch {
    return value;
  }
};

export default function DisputesPanel() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isSupportUser = Boolean(user?.role === 'admin' || user?.role === 'moderator' || user?.isSuperadmin);
  const [searchParams, setSearchParams] = useSearchParams();
  const [formStatus, setFormStatus] = useState(searchParams.get('status') || 'OPEN');
  const [formDisputeId, setFormDisputeId] = useState(searchParams.get('dispute_id') || '');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState({ id: null, type: null });
  const [reloadFlag, setReloadFlag] = useState(0);

  const appliedStatus = searchParams.get('status') || 'OPEN';
  const appliedDisputeId = searchParams.get('dispute_id') || '';
  const highlightedId = appliedDisputeId || '';
  const canForceResolve = Boolean(user?.isSuperadmin || user?.role === 'admin');

  useEffect(() => {
    setFormStatus(appliedStatus);
    setFormDisputeId(appliedDisputeId);
  }, [appliedStatus, appliedDisputeId]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const params = {};
        if (appliedStatus && appliedStatus !== 'ALL') params.status = appliedStatus;
        if (appliedDisputeId) params.dispute_id = appliedDisputeId;
        const { data } = await listDisputes(params);
        if (!active) return;
        setItems(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.message || 'No se pudieron cargar las disputas');
        setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [appliedStatus, appliedDisputeId, reloadFlag]);

  const submitFilters = (event) => {
    event.preventDefault();
    const params = {};
    if (formStatus) params.status = formStatus;
    if (formDisputeId.trim()) params.dispute_id = formDisputeId.trim();
    setSearchParams(params);
  };

  const clearFilters = () => {
    setFormStatus('OPEN');
    setFormDisputeId('');
    setSearchParams({ status: 'OPEN' });
  };

  const refreshList = () => setReloadFlag((flag) => flag + 1);
  const setBusy = (id, type) => setBusyAction({ id, type });
  const isBusy = (id, type) => busyAction.id === id && busyAction.type === type;

  const takeDispute = async (dispute) => {
    setBusy(dispute.id, 'assign');
    try {
      await assignDisputeModerator(dispute.id);
      addToast('Disputa asignada correctamente', 'success');
      refreshList();
    } catch (err) {
      addToast(err?.response?.data?.message || 'No se pudo asignar la disputa', 'error');
    } finally {
      setBusy(null, null);
    }
  };

  const resolve = async (dispute, decision) => {
    const confirmMessage =
      decision === 'buyer_win'
        ? 'Confirmas que reembolsaras al comprador en esta disputa?'
        : 'Confirmas liberar el pago al vendedor en esta disputa?';
    if (!window.confirm(confirmMessage)) return;
    const note = window.prompt('Describe brevemente la decision (opcional):', '') || '';
    setBusy(dispute.id, decision);
    try {
      await resolveDispute(dispute.id, { decision, resolution_note: note.trim() || undefined });
      addToast('Disputa actualizada', 'success');
      refreshList();
    } catch (err) {
      addToast(err?.response?.data?.message || 'No se pudo actualizar la disputa', 'error');
    } finally {
      setBusy(null, null);
    }
  };

  const renderCard = (item) => {
    const statusOpen = String(item.status || '').toUpperCase() === 'OPEN';
    const statusMeta = disputeStatusMeta[item.status] || disputeStatusMeta.OPEN;
    const orderStatusLabel = orderStatusLabels[item.order_status] || item.order_status;
    const isMine = item.moderator_id && user?.id && String(item.moderator_id) === String(user.id);
    const requiresAssignment = statusOpen && !item.moderator_id;
    const canAssign = statusOpen && isSupportUser;
    const canResolve = statusOpen && (canForceResolve || isMine);

    return (
      <article
        key={item.id}
        className={`rounded-xl border bg-white p-4 shadow-sm transition ${
          highlightedId === item.id ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-xs uppercase tracking-wide text-slate-400">Disputa</p>
            <p className="text-lg font-semibold text-slate-900">{item.id}</p>
            <p className="text-xs text-slate-500">Creada: {formatDate(item.created_at)}</p>
          </div>
          <span
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${statusMeta.classes}`}
          >
            {statusMeta.label}
          </span>
        </div>

        <div className="mt-4 grid gap-3 text-sm text-slate-600 md:grid-cols-2">
          <div>
            <p className="text-xs uppercase text-slate-400">Orden</p>
            <p className="font-semibold text-slate-900">#{item.order_id}</p>
            <p className="text-xs text-slate-500">Estado: {orderStatusLabel}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-400">ModeraciÃ³n</p>
            {item.moderator_name ? (
              <p className="font-semibold text-slate-900">
                {item.moderator_name} {isMine && <span className="text-xs text-blue-600">(tÃº)</span>}
              </p>
            ) : (
              <p className="text-slate-500">Sin asignar</p>
            )}
            {item.moderator_joined_at && (
              <p className="text-xs text-slate-500">Desde: {formatDate(item.moderator_joined_at)}</p>
            )}
          </div>
          <div>
            <p className="text-xs uppercase text-slate-400">Comprador</p>
            <p className="font-medium text-slate-800">{item.buyer_name || item.buyer_id}</p>
          </div>
          <div>
            <p className="text-xs uppercase text-slate-400">Vendedor</p>
            <p className="font-medium text-slate-800">{item.seller_name || item.seller_id}</p>
          </div>
        </div>

        <div className="mt-4 space-y-2 text-sm text-slate-700">
          <div>
            <span className="font-semibold">Motivo:</span> {item.reason}
          </div>
          {item.resolution && (
            <div>
              <span className="font-semibold">ResoluciÃ³n:</span> {item.resolution}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500">
          {requiresAssignment && (
            <span className="inline-flex items-center rounded bg-amber-100 px-2 py-1 font-semibold text-amber-800">
              Esperando que un moderador acepte el caso
            </span>
          )}
          {highlightedId === item.id && (
            <span className="inline-flex items-center rounded bg-indigo-50 px-2 py-1 font-semibold text-indigo-700">
              Filtro aplicado desde notificaciÃ³n
            </span>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <Link
            to={`/orden/${item.order_id}`}
            className="inline-flex items-center rounded border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-slate-400"
          >
            Ver orden
          </Link>
          {canAssign && (
            <button
              type="button"
              onClick={() => takeDispute(item)}
              disabled={isBusy(item.id, 'assign')}
              className="inline-flex items-center rounded bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
            >
              {isBusy(item.id, 'assign') ? 'Asignando...' : 'Aceptar disputa'}
            </button>
          )}
          {canResolve && (
            <>
              <button
                type="button"
                onClick={() => resolve(item, 'buyer_win')}
                disabled={isBusy(item.id, 'buyer_win')}
                className="inline-flex items-center rounded bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {isBusy(item.id, 'buyer_win') ? 'Aplicando...' : 'Reembolso al comprador'}
              </button>
              <button
                type="button"
                onClick={() => resolve(item, 'seller_win')}
                disabled={isBusy(item.id, 'seller_win')}
                className="inline-flex items-center rounded bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
              >
                {isBusy(item.id, 'seller_win') ? 'Aplicando...' : 'Liberar saldo al vendedor'}
              </button>
            </>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Centro de disputas</h1>
        <p className="text-sm text-slate-500">
          Asigna casos activos, revisa las pruebas y decide si corresponde reembolsar al comprador o liberar el pago al vendedor.
        </p>
      </div>

      <form
        onSubmit={submitFilters}
        className="grid gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4"
      >
        <div>
          <label className="text-xs font-semibold uppercase text-slate-400">Estado</label>
          <select
            value={formStatus}
            onChange={(event) => setFormStatus(event.target.value)}
            className="mt-1 w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none"
          >
            {statusFilters.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-2">
          <label className="text-xs font-semibold uppercase text-slate-400">ID de disputa</label>
          <input
            type="text"
            value={formDisputeId}
            onChange={(event) => setFormDisputeId(event.target.value)}
            placeholder="UUID o deja vacÃ­o para todas"
            className="mt-1 w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none"
          />
        </div>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            className="inline-flex flex-1 items-center justify-center rounded bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Aplicar filtros
          </button>
          <button
            type="button"
            onClick={clearFilters}
            className="inline-flex items-center justify-center rounded border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-600 hover:border-slate-400"
          >
            Limpiar
          </button>
        </div>
      </form>

      {loading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">Cargando disputas...</div>
      ) : error ? (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">{error}</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
          No encontramos disputas con los filtros seleccionados.
        </div>
      ) : (
        <div className="space-y-4">{items.map(renderCard)}</div>
      )}
    </div>
  );
}


