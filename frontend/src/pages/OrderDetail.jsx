import React, { useEffect, useMemo, useState } from 'react';
<<<<<<< HEAD
import { useParams } from 'react-router-dom';
import { listMyOrders, listMySales, confirmOrder, disputeOrder, deliverOrder, createWebpayTransaction, listOrderMessages, sendOrderMessage, markOrderRead } from '../services/api';
=======
import { Link, useParams, useNavigate } from 'react-router-dom';
import {
  getOrderDetail,
  confirmOrder,
  disputeOrder,
  deliverOrder,
  startDelivery,
  webpayInit,
  listOrderMessages,
  sendOrderMessage,
  markOrderRead,
  assignDisputeModerator,
  rateOrder,
  releaseOrder,
  resolveDispute,
} from '../services/api';
>>>>>>> Damian
import apiClient from '../services/api';
import { navigateToWebpay } from "../utils/payments";
import { useAuth } from '../context/AuthContext';
<<<<<<< HEAD
import { redirectToWebpay } from '../utils/webpay';
=======
import { useToast } from '../context/ToastContext';

const API_ORIGIN = (() => {
  try {
    return new URL(apiClient.defaults.baseURL || (import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api')).origin;
  } catch {
    return 'http://localhost:3001';
  }
})();

const resolveImage = (raw) => {
  if (!raw) return 'https://source.unsplash.com/featured/400x300?gaming';
  if (raw.startsWith('/uploads')) return `${API_ORIGIN}${raw}`;
  return raw;
};

const toneClasses = {
  primary: 'bg-slate-900 hover:bg-slate-800 focus-visible:ring-slate-500',
  danger: 'bg-rose-600 hover:bg-rose-500 focus-visible:ring-rose-500',
  warning: 'bg-amber-600 hover:bg-amber-500 focus-visible:ring-amber-500',
};

const CONFIRM_MODAL_BASE = {
  open: false,
  title: '',
  description: '',
  confirmLabel: 'Confirmar',
  cancelLabel: 'Cancelar',
  tone: 'primary',
  action: null,
  busy: false,
  error: null,
  content: null,
};

const DISPUTE_MODAL_BASE = {
  open: false,
  reason: 'Producto no recibido',
  busy: false,
  error: null,
};

function ActionModal({
  open,
  title,
  description,
  onCancel,
  onConfirm,
  confirmLabel = 'Confirmar',
  cancelLabel = 'Cancelar',
  tone = 'primary',
  busy = false,
  error = null,
  disableConfirm = false,
  children,
}) {
  if (!open) return null;
  const confirmClasses = toneClasses[tone] || toneClasses.primary;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
      <div
        className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={busy ? undefined : onCancel}
        role="presentation"
      />
      <div className="relative w-full max-w-md space-y-4 rounded-xl bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
            {description && <p className="mt-1 text-sm text-slate-600">{description}</p>}
          </div>
          <button
            type="button"
            onClick={busy ? undefined : onCancel}
            className="text-slate-400 transition hover:text-slate-600"
          >
            <span className="sr-only">Cerrar</span>
            <span aria-hidden="true">&times;</span>
          </button>
        </div>
        {children && <div className="text-sm text-slate-600">{children}</div>}
        {error && (
          <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">
            {error}
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <button
            type="button"
            onClick={busy ? undefined : onCancel}
            disabled={busy}
            className="rounded border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy || disableConfirm}
            className={`rounded px-4 py-2 text-sm font-semibold text-white transition focus-visible:outline-none focus-visible:ring-2 ${confirmClasses} disabled:cursor-not-allowed disabled:opacity-60`}
          >
            {busy ? 'Procesando...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
>>>>>>> Damian

export default function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState('');
  const [msgFile, setMsgFile] = useState(null);
<<<<<<< HEAD
  const { user } = useAuth();
  const resolveAmount = () => {
    if (!order) return 0;
    if (order.total_clp != null) return Math.round(Number(order.total_clp));
    if (order.amount_clp != null) return Math.round(Number(order.amount_clp));
    const unit = Number(order.unit_price_clp || order.price_clp || 0);
    const qty = Number(order.quantity || 1);
    return Math.round(unit * qty);
=======
  const [deliveryNote, setDeliveryNote] = useState('');
  const [deliveryFiles, setDeliveryFiles] = useState([]);
  const [ratingForm, setRatingForm] = useState({ score: '5', comment: '' });
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState('');
  const [joinBusy, setJoinBusy] = useState(false);
  const [resolveBusy, setResolveBusy] = useState('');
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [confirmModal, setConfirmModal] = useState(CONFIRM_MODAL_BASE);
  const [disputeModal, setDisputeModal] = useState(DISPUTE_MODAL_BASE);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const parseError = (err, fallback = 'No pudimos completar la acciÃ³n. IntÃ©ntalo otra vez.') =>
    err?.response?.data?.message || err?.message || fallback;

  const closeConfirmModal = () => setConfirmModal(() => ({ ...CONFIRM_MODAL_BASE }));
  const openConfirmModal = (config = {}) =>
    setConfirmModal(() => ({ ...CONFIRM_MODAL_BASE, open: true, ...config }));
  const handleConfirmModal = async () => {
    if (!confirmModal.action) {
      closeConfirmModal();
      return;
    }
    setConfirmModal((prev) => ({ ...prev, busy: true, error: null }));
    try {
      await confirmModal.action();
      closeConfirmModal();
    } catch (err) {
      setConfirmModal((prev) => ({
        ...prev,
        busy: false,
        error: parseError(err),
      }));
    }
  };

  const closeDisputeModal = () => setDisputeModal(() => ({ ...DISPUTE_MODAL_BASE }));
  const openDisputeModal = () => {
    if (!order) return;
    setDisputeModal(() => ({
      ...DISPUTE_MODAL_BASE,
      open: true,
      reason: isSeller ? 'Necesito asistencia con el comprador' : 'Producto no recibido',
    }));
  };
  const submitDisputeModal = async () => {
    if (!order) return;
    const reason = disputeModal.reason?.trim() || 'sin_detalle';
    setDisputeModal((prev) => ({ ...prev, busy: true, error: null }));
    try {
      await disputeOrder(order.id, { reason });
      closeDisputeModal();
      await load();
    } catch (err) {
      setDisputeModal((prev) => ({
        ...prev,
        busy: false,
        error: parseError(err, 'No se pudo abrir la disputa.'),
      }));
    }
>>>>>>> Damian
  };

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await getOrderDetail(id);
      setOrder(data);
      if (!deliveryNote && data?.delivery_payload?.note) {
        setDeliveryNote(data.delivery_payload.note);
      }
    } catch {
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  useEffect(() => {
    if (order?.viewer_rating) {
      setRatingForm({
        score: String(order.viewer_rating.score ?? 5),
        comment: order.viewer_rating.comment || '',
      });
    } else {
      setRatingForm({ score: '5', comment: '' });
    }
  }, [order?.viewer_rating]);

  const isBuyer = useMemo(() => user && order && String(order.buyer_id || '') === String(user.id || ''), [user, order]);
  const isSeller = useMemo(() => user && order && String(order.seller_id || '') === String(user.id || ''), [user, order]);
  const isModerator = useMemo(() => order?.viewer_role === 'moderator', [order]);
  const isSupportUser = useMemo(
    () => user && (user.role === 'admin' || user.role === 'moderator' || user.isSuperadmin),
    [user]
  );
  const canJoinAsModerator = useMemo(() => {
    if (!isSupportUser) return false;
    if (!order?.dispute) return false;
    return order.dispute.status === 'OPEN' && !order.dispute.moderator_id;
  }, [isSupportUser, order]);
  const canResolveDispute = useMemo(() => {
    if (!order?.dispute || order.dispute.status !== 'OPEN') return false;
    if (!isSupportUser) return false;
    const assigned = order.dispute.moderator_id;
    if (!assigned) {
      return Boolean(user?.role === 'admin' || user?.isSuperadmin);
    }
    if (user?.id && String(assigned) === String(user.id)) return true;
    return Boolean(user?.isSuperadmin || user?.role === 'admin');
  }, [order?.dispute, isSupportUser, user?.id, user?.isSuperadmin, user?.role]);
  const statusLabel = useMemo(() => {
    if (!order) return '';
    const map = {
      CREATED: 'Creada',
      PAYMENT_PENDING: 'Pago pendiente',
      PAID_HELD: 'Pago retenido',
      DELIVERY_IN_PROGRESS: 'Entrega en curso',
      DELIVERED_BY_SELLER: 'Entregado por el vendedor',
      CONFIRMED_BY_BUYER: 'Confirmado por el comprador',
      RELEASED: 'Pago liberado',
      DISPUTED: 'En disputa',
      REFUNDED: 'Reembolsado',
      CANCELLED: 'Cancelada',
      FAILED: 'Fallida',
    };
    return map[order.status] || order.status;
  }, [order]);
  const canStartDelivery = isSeller && order && order.status === 'PAID_HELD';
  const canDeliver = isSeller && order && order.status === 'DELIVERY_IN_PROGRESS';
  const canConfirm = isBuyer && order && order.status === 'DELIVERED_BY_SELLER';
  const canOpenDispute = useMemo(() => {
    if (!order) return false;
    const allowed = ['PAID_HELD', 'DELIVERY_IN_PROGRESS', 'DELIVERED_BY_SELLER'];
    return isBuyer && allowed.includes(order.status);
  }, [order, isBuyer]);
  const deliveryPayload = useMemo(() => {
    if (!order?.delivery_payload) return null;
    if (typeof order.delivery_payload === 'string') {
      try { return JSON.parse(order.delivery_payload); } catch { return null; }
    }
    return order.delivery_payload;
  }, [order]);

  const loadMessages = async () => {
    if (!id) return;
    try {
      const { data } = await listOrderMessages(id);
      setMessages(data || []);
    } catch {}
  };

  useEffect(() => {
    loadMessages();
    const t = setInterval(loadMessages, 5000);
    return () => clearInterval(t);
  }, [id]);

  useEffect(() => {
    try {
      const base = new URL(apiClient.defaults.baseURL);
      const proto = base.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = (typeof window!=='undefined' && window.localStorage.getItem('project-g-session'))
        ? JSON.parse(window.localStorage.getItem('project-g-session')).token
        : null;
      if (!token) return;
      const ws = new WebSocket(`${proto}//${base.host}/ws?token=${encodeURIComponent(token)}`);
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data?.type === 'ORDER_MESSAGE' && String(data.order_id) === String(id)) {
            setMessages((prev)=>[...prev, data.message]);
          }
        } catch {}
      };
      return () => ws.close();
    } catch {}
  }, [id]);

  const pay = async () => {
<<<<<<< HEAD
    try {
      const amount = resolveAmount();
      const buyOrder = `PG-${order.id}-${Date.now()}`;
      const sessionId = `${order.id}-${Date.now()}`;
      const headers = { 'Idempotency-Key': `od-${Date.now()}` };
      const { data } = await createWebpayTransaction(
        { order_id: order.id, amount, buyOrder, sessionId },
        headers
      );
      redirectToWebpay(data.url, data.token);
    } catch (error) {
      alert('No se pudo iniciar el pago');
=======
    const { data } = await webpayInit(order.id, { 'Idempotency-Key': `od-${Date.now()}` });
    navigateToWebpay(navigate, { orderId: order.id, token: data.token, url: data.url });
  };
  const startDeliveryFlow = () => {
    if (!order) return;
    openConfirmModal({
      title: 'Confirmar inicio de entrega',
      description:
        'Al iniciar la entrega se notificarÃ¡ al comprador y comenzarÃ¡ el conteo para adjuntar pruebas.',
      confirmLabel: 'Comenzar entrega',
      tone: 'primary',
      action: async () => {
        await startDelivery(order.id);
        await load();
      },
    });
  };
  const confirmReception = () => {
    if (!order) return;
    openConfirmModal({
      title: order.has_evidence ? 'Confirmar recepciÃ³n' : 'Confirmar sin evidencias',
      description: order.has_evidence
        ? 'Confirma Ãºnicamente si ya recibiste tu pedido. Esta acciÃ³n liberarÃ¡ el pago al vendedor.'
        : 'El vendedor no adjuntÃ³ pruebas. Si confirmas igualmente, el pago se liberarÃ¡.',
      confirmLabel: 'Confirmar recepciÃ³n',
      tone: order.has_evidence ? 'primary' : 'warning',
      action: async () => {
        await confirmOrder(order.id);
        await load();
      },
    });
  };
  const submitDelivery = async (e) => {
    e.preventDefault();
    if (!deliveryNote && deliveryFiles.length === 0) return;
    const payload = { note: deliveryNote, files: deliveryFiles };
    const runDelivery = async () => {
      await deliverOrder(order.id, payload);
      setDeliveryFiles([]);
      setDeliveryNote('');
      await load();
    };
    if (payload.files.length === 0) {
      openConfirmModal({
        title: 'Â¿Entregar sin pruebas?',
        description:
          'No adjuntaste archivos de respaldo. En caso de disputa podrÃ­as necesitar evidencias para proteger el pago.',
        confirmLabel: 'Entregar sin pruebas',
        tone: 'danger',
        action: runDelivery,
      });
      return;
    }
    await runDelivery();
  };
  const joinAsModerator = async () => {
    if (!order?.dispute) return;
    setJoinBusy(true);
    try {
      await assignDisputeModerator(order.dispute.id);
      await load();
    } catch (err) {
      window.alert(err?.response?.data?.message || 'No se pudo asumir la disputa');
    } finally {
      setJoinBusy(false);
    }
  };
  const releaseFunds = async () => {
    if (!order) return;
    setReleaseBusy(true);
    try {
      await releaseOrder(order.id);
      await load();
    } catch (err) {
      window.alert(err?.response?.data?.message || 'No se pudo liberar el pago');
    } finally {
      setReleaseBusy(false);
    }
  };
  const resolveDisputeAction = async (decision) => {
    if (!order?.dispute?.id) return;
    const confirmText =
      decision === 'buyer_win'
        ? 'Resolverás a favor del comprador y se reembolsará el pago. ¿Confirmas?'
        : 'Resolverás a favor del vendedor y se liberará el pago. ¿Confirmas?';
    if (!window.confirm(confirmText)) return;
    const note = window.prompt('Describe brevemente tu decisión (opcional):', '') || '';
    setResolveBusy(decision);
    try {
      await resolveDispute(order.dispute.id, {
        decision,
        resolution_note: note.trim() || undefined,
      });
      addToast('Disputa actualizada correctamente', 'success');
      await load();
    } catch (err) {
      addToast(parseError(err, 'No se pudo resolver la disputa'), 'error');
    } finally {
      setResolveBusy('');
    }
  };
  const submitRating = async (e) => {
    e.preventDefault();
    if (!order) return;
    setRatingBusy(true);
    setRatingError('');
    try {
      await rateOrder(order.id, {
        score: Number(ratingForm.score),
        comment: ratingForm.comment,
      });
      await load();
    } catch (err) {
      setRatingError(err?.response?.data?.message || 'No pudimos registrar tu calificaciÃ³n');
    } finally {
      setRatingBusy(false);
>>>>>>> Damian
    }
  };

  const ratingStars = (value) => {
    const total = 5;
    const normalized = Math.max(0, Math.min(total, Math.round(Number(value) || 0)));
    return 'â˜…'.repeat(normalized) + 'â˜†'.repeat(total - normalized);
  };
  const disputeStatusClasses = (status) => {
    switch (status) {
      case 'OPEN':
        return 'bg-amber-100 text-amber-800';
      case 'BUYER_WIN':
        return 'bg-emerald-100 text-emerald-700';
      case 'SELLER_WIN':
        return 'bg-indigo-100 text-indigo-700';
      case 'CANCELLED':
        return 'bg-slate-200 text-slate-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };
  const toNumber = (x) => {
    const n = Number(x);
    return Number.isFinite(n) ? n : 0;
  };
  const fmt = (n) => toNumber(n).toLocaleString('es-CL', { style:'currency', currency:'CLP', minimumFractionDigits:0 });
  const evidence = order?.delivery_files || [];
  const canSeeEvidence = Boolean(order?.can_view_delivery_files);
  const viewerLabel = isBuyer ? 'Comprador' : isSeller ? 'Vendedor' : isModerator ? 'Moderador' : 'Participante';
  const disputeDescription = isSeller
    ? 'Explica por quÃ© necesitas que el equipo intervenga con este comprador.'
    : 'Describe brevemente el problema. Nuestro equipo revisarÃ¡ tu caso con esta informaciÃ³n.';
  const disputePlaceholder = isSeller
    ? 'Ej: El comprador no confirma pese a haber recibido el pedido.'
    : 'Ej: No recibÃ­ el producto o las credenciales no funcionan.';
  const listing = useMemo(() => {
    if (!order) return null;
    if (order.listing) return order.listing;
    return {
      id: order.listing_id,
      title: order.listing_title,
      description: order.listing_description,
      image_url: order.listing_image_url,
      price_clp: order.listing_price_clp,
      category: order.listing_category,
    };
  }, [order]);
  const listingImage = resolveImage(listing?.image_url);
  const viewerRating = order?.viewer_rating || null;
  const counterpartyRating = isBuyer ? order?.seller_rating : order?.buyer_rating;
  const viewerCanRate = Boolean(order?.viewer_can_rate);
  const finalRatingStatuses = new Set(['CONFIRMED_BY_BUYER', 'RELEASED', 'REFUNDED', 'CANCELLED']);
  const showRatingsSection =
    Boolean(viewerRating || counterpartyRating) ||
    (order && finalRatingStatuses.has(order.status));
  const canReleaseFunds = Boolean(isSupportUser && order && order.status === 'CONFIRMED_BY_BUYER');

  if (loading) return <div className="max-w-xl mx-auto py-10 px-4 text-slate-500">Cargando...</div>;
  if (!order) return <div className="max-w-xl mx-auto py-10 px-4 text-slate-500">Orden no encontrada</div>;

  return (
    <>
    <div className="max-w-2xl mx-auto py-10 px-4 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold mb-2">Orden #{order.id}</h1>
        <div className="text-slate-600 mb-1">Total: <span className="font-medium">{fmt(order.total_clp || order.amount_clp)}</span></div>
        <div className="text-slate-600 mb-1">Estado: <span className="font-medium">{statusLabel}</span></div>
        <div className="text-slate-600 mb-4">Tu rol: <span className="font-medium">{viewerLabel}</span></div>
        <div className="text-sm text-slate-500">Vendedor:
          {' '}
          <Link to={`/perfil-publico/${order.seller_id}`} className="text-indigo-600 hover:underline">
            {order.seller_name || '---'}
          </Link>
        </div>
        <div className="text-sm text-slate-500 mb-3">Comprador:
          {' '}
          <Link to={`/perfil-publico/${order.buyer_id}`} className="text-indigo-600 hover:underline">
            {order.buyer_name || '---'}
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {isBuyer && order.status === 'CREATED' && (
            <button className="px-3 py-1 rounded bg-indigo-600 text-white text-sm" onClick={pay}>Pagar</button>
          )}
          {canStartDelivery && (
            <button className="px-3 py-1 rounded bg-slate-800 text-white text-sm" onClick={startDeliveryFlow}>Comenzar entrega</button>
          )}
          {canConfirm && (
            <button className="px-3 py-1 rounded bg-emerald-600 text-white text-sm" onClick={confirmReception}>Confirmar recepcion</button>
          )}
          {canOpenDispute && (
            <button className="px-3 py-1 rounded bg-amber-600 text-white text-sm" onClick={openDisputeModal}>Abrir disputa</button>
          )}
          {canReleaseFunds && (
            <button
              className="px-3 py-1 rounded bg-blue-700 text-white text-sm disabled:opacity-60"
              onClick={releaseFunds}
              disabled={releaseBusy}
            >
              {releaseBusy ? 'Liberando...' : 'Liberar pago'}
            </button>
          )}
        </div>
        {isModerator && order.dispute && (
          <div className="mt-4 border border-blue-200 bg-blue-50 rounded p-3 text-sm text-blue-900">
            EstÃ¡s interviniendo como moderador. Usa el chat para pedir antecedentes y registra la resoluciÃ³n en la consola de disputas.
          </div>
        )}
        {order.dispute && (
          <div className="mt-4 border border-amber-200 bg-amber-50 rounded p-3 text-sm space-y-2">
            <div className="flex items-center justify-between">
              <div className="font-semibold text-amber-800">Disputa activa</div>
              <span
                className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-semibold ${disputeStatusClasses(
                  order.dispute.status
                )}`}
              >
                {order.dispute.status}
              </span>
            </div>
            <div>
              <span className="font-medium text-slate-700">Motivo:</span> {order.dispute.reason}
            </div>
            {order.dispute.moderator_name && (
              <div>Moderador asignado: {order.dispute.moderator_name}</div>
            )}
            {order.dispute.resolution && (
              <div>
                <span className="font-medium text-slate-700">ResoluciÃ³n:</span>{' '}
                {order.dispute.resolution}
              </div>
            )}
            {isSupportUser && order.dispute.id && (
              <Link
                to={`/admin/disputas?dispute_id=${order.dispute.id}`}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                Abrir en panel de disputas
              </Link>
            )}
            {canJoinAsModerator && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={joinAsModerator}
                  disabled={joinBusy}
                  className="px-3 py-1 rounded bg-blue-600 text-white text-xs"
                >
                  {joinBusy ? 'Uniendo...' : 'Unirme como moderador'}
                </button>
              </div>
            )}
            {canResolveDispute && (
              <div className="mt-3 border-t border-amber-100 pt-3 space-y-2">
                <p className="text-xs text-amber-700">
                  Decide el resultado solo después de revisar todo el chat y las evidencias.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={resolveBusy === 'buyer_win'}
                    onClick={() => resolveDisputeAction('buyer_win')}
                    className="inline-flex items-center rounded bg-rose-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {resolveBusy === 'buyer_win' ? 'Resolviendo...' : 'Ir a favor del comprador'}
                  </button>
                  <button
                    type="button"
                    disabled={resolveBusy === 'seller_win'}
                    onClick={() => resolveDisputeAction('seller_win')}
                    className="inline-flex items-center rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {resolveBusy === 'seller_win' ? 'Resolviendo...' : 'Ir a favor del vendedor'}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {order.status === 'DELIVERY_IN_PROGRESS' && (
        <div className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded p-3">
          El vendedor estÃ¡ preparando la entrega. AdjuntarÃ¡ evidencias dentro del plazo acordado.
        </div>
      )}
      {order.status === 'DELIVERED_BY_SELLER' && (
        <div className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded p-3">
          Revisa las pruebas antes de confirmar. Si existe algÃºn problema, abre una disputa.
          {!order.has_evidence && (
            <div className="text-xs text-amber-600 mt-1">Advertencia: no hay pruebas asociadas a esta entrega.</div>
          )}
        </div>
      )}

      {listing && (
        <div className="border border-slate-200 rounded p-4 flex gap-4 items-center bg-white">
          <img src={listingImage} alt={listing.title} className="w-28 h-28 rounded object-cover border" />
          <div className="flex-1">
            <div className="text-sm uppercase text-slate-500">{listing.category || 'General'}</div>
            <div className="text-lg font-semibold text-slate-800">{listing.title}</div>
            {listing.description && (
              <p className="text-sm text-slate-600 line-clamp-2 mt-1">{listing.description}</p>
            )}
            <div className="text-sm text-slate-600 mt-2">
              Precio catÃ¡logo: <span className="font-medium">{fmt(listing.price_clp)}</span>
            </div>
          </div>
        </div>
      )}

      {canDeliver && (
        <form onSubmit={submitDelivery} className="border border-slate-200 rounded p-4 space-y-3">
          <div className="font-medium text-slate-700">Entregar pedido</div>
          <p className="text-sm text-slate-500">Adjunta hasta 20 imÃ¡genes o videos como evidencia de entrega.</p>
          <textarea
            value={deliveryNote}
            onChange={(e)=>setDeliveryNote(e.target.value)}
            placeholder="Notas o instrucciones para el comprador"
            className="w-full border rounded p-2 text-sm"
            rows={3}
          />
          <input
            type="file"
            multiple
            accept="image/*,video/*"
            onChange={(e)=> setDeliveryFiles(Array.from(e.target.files || []).slice(0,20))}
            className="text-sm"
          />
          {deliveryFiles.length > 0 && (
            <div className="text-xs text-slate-500">Adjuntos seleccionados: {deliveryFiles.length}</div>
          )}
          <div className="flex justify-end">
            <button type="submit" className="px-3 py-1 rounded bg-slate-800 text-white text-sm">Enviar entrega</button>
          </div>
        </form>
      )}

      {!canSeeEvidence && order?.has_evidence && (
        <div className="border border-amber-200 rounded p-4 bg-amber-50 text-sm text-amber-800">
          El vendedor subio evidencias privadas. Nuestro equipo puede revisarlas si se abre una disputa.
        </div>
      )}

      {canSeeEvidence && (evidence.length > 0 || deliveryPayload?.note) && (
        <div className="border border-slate-200 rounded p-4 space-y-3">
          <div className="font-medium text-slate-700">Pruebas de entrega</div>
          {deliveryPayload?.note && (
            <div className="text-sm text-slate-600">
              <span className="font-semibold">Nota del vendedor:</span> {deliveryPayload.note}
            </div>
          )}
          {evidence.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {evidence.map((file) => (
                <div key={file.id} className="border rounded p-2 text-xs space-y-2 bg-white">
                  <div className="text-slate-500">{new Date(file.created_at).toLocaleString()}</div>
                  {file.file_type && file.file_type.startsWith('video') ? (
                    <video controls src={file.file_url} className="w-full rounded" />
                  ) : (
                    <a href={file.file_url} target="_blank" rel="noreferrer">
                      <img src={file.file_url} alt="Evidencia" className="w-full rounded object-cover max-h-48" />
                    </a>
                  )}
                  <div className="text-slate-500 break-all">{file.file_type}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="border border-slate-200 rounded">
        <div className="px-3 py-2 border-b bg-slate-50 text-slate-700 font-medium">Chat de la orden</div>
        <div className="h-64 overflow-y-auto p-3 space-y-3">
          {messages.length === 0 && (
            <div className="text-slate-500 text-sm">Sin mensajes aun.</div>
          )}
          {messages.map((m) => {
            const isSystem = m.is_system;
            const isModeratorMessage = Boolean(m.is_moderator);
            const isSelf = user && String(m.sender_id) === String(user.id);
            let label = 'Usuario';
            if (isSystem) label = 'Sistema';
            else if (isModeratorMessage) label = 'Moderador';
            else if (isSelf) label = 'TÃº';
            else if (m.sender_name) label = m.sender_name;
            const containerClass = isSystem
              ? 'text-xs text-slate-500 italic bg-slate-50 rounded p-2'
              : isModeratorMessage
              ? 'text-sm border border-yellow-300 bg-yellow-50 text-red-700 rounded p-3 shadow-sm'
              : 'text-sm border border-slate-100 bg-white rounded p-3 shadow-sm';
            return (
              <div key={m.id} className={containerClass}>
                <div className="text-slate-500 text-xs mb-1 flex items-center justify-between">
                  <span>
                    {new Date(m.created_at).toLocaleString()} -{' '}
                    <span className="font-medium text-slate-700">{label}</span>
                  </span>
                  {isModeratorMessage && !isSystem && (
                    <span className="text-[0.6rem] uppercase font-semibold text-red-700">
                      Moderador
                    </span>
                  )}
                </div>
                {m.body && (
                  <div className={isModeratorMessage ? 'whitespace-pre-wrap text-red-700' : 'whitespace-pre-wrap'}>
                    {m.body}
                  </div>
                )}
                {m.image_url && (
                  <a href={m.image_url} target="_blank" rel="noreferrer" className="inline-block mt-2">
                    <img
                      src={m.image_url}
                      alt="adjunto"
                      className="max-h-40 rounded border border-slate-200"
                    />
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <form className="p-3 border-t space-y-2" onSubmit={async (e)=>{
          e.preventDefault();
          if (!msgText && !msgFile) return;
          await sendOrderMessage(id, { body: msgText, imageFile: msgFile });
          setMsgText(''); setMsgFile(null);
          await loadMessages();
          await markOrderRead(id).catch(()=>{});
        }}>
          <textarea value={msgText} onChange={(e)=>setMsgText(e.target.value)} placeholder="Escribe un mensaje" className="w-full border rounded p-2 text-sm" rows={2} />
          <div className="flex items-center justify-between gap-2">
            <input type="file" accept="image/*" onChange={(e)=> setMsgFile(e.target.files?.[0] || null)} className="text-sm" />
            <button className="px-3 py-1 rounded bg-indigo-600 text-white text-sm" type="submit">Enviar</button>
          </div>
        </form>
      <div className="px-3 pb-3">
        <button
          className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-xs"
          onClick={async () => {
            try {
                await markOrderRead(id);
              } catch (err) {
                if (err?.response?.status === 403) {
                  window.alert('No tienes permisos para marcar este chat como leÃ­do.');
                }
              } finally {
                await loadMessages();
              }
            }}
          >
            Marcar como leido
          </button>
        </div>
      </div>

      {showRatingsSection && (
        <div className="border border-slate-200 rounded p-4 space-y-4 bg-white">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-slate-800">Calificaciones</h2>
            <span className="text-xs text-slate-500">
              Esta secciÃ³n aparece cuando la entrega estÃ¡ completada
            </span>
          </div>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">Tu evaluaciÃ³n</h3>
              {viewerCanRate ? (
                <form className="space-y-2" onSubmit={submitRating}>
                  <div>
                    <label className="text-xs text-slate-500">Puntaje</label>
                    <select
                      className="mt-1 w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                      value={ratingForm.score}
                      onChange={(e) => {
                        setRatingError('');
                        setRatingForm((prev) => ({ ...prev, score: e.target.value }));
                      }}
                      disabled={ratingBusy}
                    >
                      {[5, 4, 3, 2, 1].map((v) => (
                        <option key={v} value={String(v)}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-500">Comentario (opcional)</label>
                    <textarea
                      rows={3}
                      className="mt-1 w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
                      value={ratingForm.comment}
                      onChange={(e) => {
                        setRatingError('');
                        setRatingForm((prev) => ({ ...prev, comment: e.target.value }));
                      }}
                      placeholder="Describe tu experiencia con la compra o venta"
                      disabled={ratingBusy}
                    />
                  </div>
                  {ratingError && <p className="text-xs text-rose-600">{ratingError}</p>}
                  <button
                    type="submit"
                    disabled={ratingBusy}
                    className="inline-flex items-center rounded bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60"
                  >
                    {ratingBusy ? 'Enviandoâ€¦' : 'Enviar calificaciÃ³n'}
                  </button>
                </form>
              ) : viewerRating ? (
                <div className="rounded border border-slate-100 bg-slate-50 p-3 text-sm text-slate-600">
                  <div className="font-semibold text-slate-800">{ratingStars(viewerRating.score)}</div>
                  {viewerRating.comment && (
                    <p className="mt-1 whitespace-pre-wrap">{viewerRating.comment}</p>
                  )}
                  <p className="text-xs text-slate-400 mt-2">
                    Enviada el {new Date(viewerRating.created_at).toLocaleString('es-CL')}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  PodrÃ¡s calificar una vez que la orden termine. Solo se permite un envÃ­o por parte.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-slate-700">
                ValoraciÃ³n de {isBuyer ? 'tu vendedor' : 'tu comprador'}
              </h3>
              {counterpartyRating ? (
                <div className="rounded border border-slate-100 bg-slate-50 p-3 text-sm text-slate-600">
                  <div className="font-semibold text-slate-800">
                    {ratingStars(counterpartyRating.score)}
                  </div>
                  {counterpartyRating.comment ? (
                    <p className="mt-1 whitespace-pre-wrap">{counterpartyRating.comment}</p>
                  ) : (
                    <p className="mt-1 text-xs text-slate-500">Sin comentario adicional.</p>
                  )}
                  <p className="text-xs text-slate-400 mt-2">
                    {counterpartyRating.rater_name || 'Usuario'} Â·{' '}
                    {new Date(counterpartyRating.created_at).toLocaleString('es-CL')}
                  </p>
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  AÃºn no recibes una calificaciÃ³n de la otra parte.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
    <ActionModal
      open={confirmModal.open}
      title={confirmModal.title}
      description={confirmModal.description}
      confirmLabel={confirmModal.confirmLabel}
      cancelLabel={confirmModal.cancelLabel}
      tone={confirmModal.tone}
      busy={confirmModal.busy}
      error={confirmModal.error}
      onCancel={closeConfirmModal}
      onConfirm={handleConfirmModal}
    >
      {confirmModal.content}
    </ActionModal>
    <ActionModal
      open={disputeModal.open}
      title="Abrir disputa"
      description={disputeDescription}
      confirmLabel="Enviar disputa"
      cancelLabel="Cancelar"
      tone="warning"
      busy={disputeModal.busy}
      error={disputeModal.error}
      disableConfirm={!disputeModal.reason?.trim()}
      onCancel={closeDisputeModal}
      onConfirm={submitDisputeModal}
    >
      <div className="space-y-2">
        <label htmlFor="dispute-reason" className="text-sm font-medium text-slate-700">Motivo</label>
        <textarea
          id="dispute-reason"
          rows={4}
          value={disputeModal.reason}
          onChange={(e)=> setDisputeModal((prev)=> ({ ...prev, reason: e.target.value }))}
          className="w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none focus:ring-1 focus:ring-slate-500"
          placeholder={disputePlaceholder}
        />
        <p className="text-xs text-slate-500">Comparte detalles concretos (fechas, capturas, usuario de juego) para acelerar la revisiÃ³n.</p>
      </div>
    </ActionModal>
    </>
  );
}

