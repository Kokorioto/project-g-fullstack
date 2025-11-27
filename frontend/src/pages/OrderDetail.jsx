import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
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
} from "../services/api";
import { navigateToWebpay } from "../utils/payments";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import apiClient from "../services/api";

const API_ORIGIN = (() => {
  try {
    return new URL(apiClient.defaults.baseURL || (import.meta.env.VITE_API_URL ?? "http://localhost:3001/api")).origin;
  } catch {
    return "http://localhost:3001";
  }
})();

const toneClasses = {
  primary: "bg-slate-900 hover:bg-slate-800 focus-visible:ring-slate-500",
  danger: "bg-rose-600 hover:bg-rose-500 focus-visible:ring-rose-500",
  warning: "bg-amber-600 hover:bg-amber-500 focus-visible:ring-amber-500",
};

const ActionModal = ({
  open,
  title,
  description,
  onCancel,
  onConfirm,
  confirmLabel = "Confirmar",
  cancelLabel = "Cancelar",
  tone = "primary",
  busy = false,
  error = null,
  disableConfirm = false,
  children,
}) => {
  if (!open) return null;
  const confirmClasses = toneClasses[tone] || toneClasses.primary;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={busy ? undefined : onCancel} />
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
            {busy ? "Procesando..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

const DISPUTE_STATUSES = {
  OPEN: "open",
  BUYER_WIN: "buyer_win",
  SELLER_WIN: "seller_win",
  CANCELLED: "cancelled",
};

export default function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState("");
  const [msgFile, setMsgFile] = useState(null);
  const [deliveryNote, setDeliveryNote] = useState("");
  const [deliveryFiles, setDeliveryFiles] = useState([]);
  const [ratingForm, setRatingForm] = useState({ score: "5", comment: "" });
  const [ratingBusy, setRatingBusy] = useState(false);
  const [ratingError, setRatingError] = useState("");
  const [showFees, setShowFees] = useState(false);
  const [joinBusy, setJoinBusy] = useState(false);
  const [resolveBusy, setResolveBusy] = useState("");
  const [releaseBusy, setReleaseBusy] = useState(false);
  const [confirmModal, setConfirmModal] = useState({ open: false });
  const [disputeModal, setDisputeModal] = useState({ open: false, reason: "", busy: false, error: null });
  const [msgLoading, setMsgLoading] = useState(true);
  const [msgError, setMsgError] = useState("");
  const msgListRef = useRef(null);
  const navigate = useNavigate();
  const { user } = useAuth();
  const { addToast } = useToast();
  const disputeModerator =
    order?.dispute?.moderator ||
    (order?.dispute?.moderator_id
      ? {
          id: order.dispute.moderator_id,
          name: order.dispute.moderator_name || null,
          joined_at: order.dispute.moderator_joined_at || null,
        }
      : null);
  const disputeModeratorId = disputeModerator?.id || null;
  const disputeStatus = order?.dispute?.status || null;
  const hasAssignedModerator = Boolean(disputeModeratorId);
  const isAssignedModerator =
    Boolean(disputeModeratorId && user?.id && String(disputeModeratorId) === String(user.id));
  const parseError = (err, fallback = "No pudimos completar la acciÃ³n. IntÃ©ntalo otra vez.") =>
    err?.response?.data?.message || err?.message || fallback;

  const isSupportUser = useMemo(() => {
    if (!user) return false;
    return (
      user.role === "admin" ||
      user.role === "moderator" ||
      user.isSuperadmin ||
      order?.viewer_role === "moderator"
    );
  }, [user, order?.viewer_role]);
  const canJoinAsModerator = useMemo(() => {
    if (!isSupportUser) return false;
    if (!disputeStatus) return false;
    return disputeStatus === "OPEN" && !hasAssignedModerator;
  }, [isSupportUser, disputeStatus, hasAssignedModerator]);
  const canResolveDispute = useMemo(() => {
    if (disputeStatus !== "OPEN") return false;
    if (!isSupportUser) return false;
    if (user?.id && disputeModeratorId && String(disputeModeratorId) === String(user.id)) return true;
    return Boolean(user?.isSuperadmin || user?.role === "admin");
  }, [disputeStatus, isSupportUser, disputeModeratorId, user?.id, user?.isSuperadmin, user?.role]);

  const statusLabel = useMemo(() => {
    const s = order?.status;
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
  }, [order?.status]);

  const loadMessages = async () => {
    if (!order) return;
    setMsgLoading(true);
    setMsgError("");
    try {
      const { data } = await listOrderMessages(order.id);
      setMessages(Array.isArray(data) ? data : []);
    } catch (err) {
      const status = err?.response?.status;
      if (status === 403) {
        setMsgError("No autorizado para el chat. Si eres soporte, acepta la disputa primero.");
      } else {
        setMsgError(parseError(err, "No se pudieron cargar los mensajes de la orden."));
      }
    } finally {
      setMsgLoading(false);
    }
  };

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await getOrderDetail(id);
      setOrder(data);
      if (data?.delivery_payload?.note) setDeliveryNote(data.delivery_payload.note);
    } catch (err) {
      setOrder(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [id]);

  useEffect(() => {
    if (!order) return;
    markOrderRead(order.id).catch(() => {});
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  useEffect(() => {
    if (msgListRef.current) {
      msgListRef.current.scrollTop = msgListRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!order || (!msgText.trim() && !msgFile)) return;
    try {
      await sendOrderMessage(order.id, { body: msgText.trim() || undefined, imageFile: msgFile });
      setMsgText("");
      setMsgFile(null);
      await loadMessages();
      await markOrderRead(order.id).catch(() => {});
    } catch (err) {
      addToast(parseError(err, "No se pudo enviar el mensaje"), "error");
    }
  };

  const handleStartDelivery = async () => {
    if (!order) return;
    setConfirmModal({
      open: true,
      title: "Iniciar entrega",
      description: "Notificaremos al comprador y quedarÃ¡ registro en el chat.",
      action: async () => {
        await startDelivery(order.id);
        await load();
      },
    });
  };

  const handleDeliver = async () => {
    if (!order) return;
    setConfirmModal({
      open: true,
      title: "Marcar entrega",
      description: "EnvÃ­a un mensaje de entrega y archivos si es necesario.",
      content: (
        <div className="space-y-2">
          <input
            type="text"
            value={deliveryNote}
            onChange={(e) => setDeliveryNote(e.target.value)}
            placeholder="Detalle de entrega"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
          <input
            type="file"
            multiple
            accept="image/*"
            onChange={(e) => setDeliveryFiles(Array.from(e.target.files || []).slice(0, 3))}
          />
        </div>
      ),
      action: async () => {
        const files = deliveryFiles;
        const note = deliveryNote;
        setConfirmModal((prev) => ({ ...prev, busy: true, error: null }));
        try {
          await deliverOrder(order.id, { files, note });
          await load();
          setDeliveryFiles([]);
        } catch (err) {
          setConfirmModal((prev) => ({ ...prev, busy: false, error: parseError(err) }));
          return;
        }
        setConfirmModal({ open: false });
      },
    });
  };

  const handleConfirmReception = async () => {
    if (!order) return;
    setConfirmModal({
      open: true,
      title: "Confirmar recepciÃ³n",
      description: "Esto liberarÃ¡ el pago al vendedor tras la validaciÃ³n.",
      action: async () => {
        await confirmOrder(order.id);
        await load();
      },
    });
  };

  const handleOpenDispute = async () => {
    if (!order) return;
    setDisputeModal((prev) => ({ ...prev, open: true, reason: "Producto no recibido" }));
  };

  const submitDispute = async () => {
    if (!order) return;
    const reason = disputeModal.reason?.trim() || "sin_detalle";
    setDisputeModal((prev) => ({ ...prev, busy: true, error: null }));
    try {
      await disputeOrder(order.id, { reason });
      await load();
      setDisputeModal({ open: false, reason: "", busy: false, error: null });
    } catch (err) {
      setDisputeModal((prev) => ({
        ...prev,
        busy: false,
        error: parseError(err, "No se pudo abrir la disputa."),
      }));
    }
  };

  const joinAsModerator = async (silent = false) => {
    if (!order?.dispute?.id) return;
    setJoinBusy(true);
    try {
      await assignDisputeModerator(order.dispute.id);
      await load();
      await loadMessages();
      if (!silent) {
        addToast("Asignaste la disputa correctamente", "success");
      }
    } catch (err) {
      if (!silent) {
        addToast(parseError(err, "No se pudo asignar la disputa"), "error");
      }
    } finally {
      setJoinBusy(false);
    }
  };

  const resolveDisputeAction = async (decision) => {
    if (!order?.dispute?.id) return;
    const confirmText =
      decision === "buyer_win"
        ? "ResolverÃ¡s a favor del comprador y se reembolsarÃ¡ el pago. Â¿Confirmas?"
        : "ResolverÃ¡s a favor del vendedor y se liberarÃ¡ el pago. Â¿Confirmas?";
    if (!window.confirm(confirmText)) return;
    const note = window.prompt("Describe brevemente tu decisiÃ³n (opcional):", "") || "";
    setResolveBusy(decision);
    try {
      await resolveDispute(order.dispute.id, {
        decision,
        resolution_note: note.trim() || undefined,
      });
      await load();
      addToast("Disputa actualizada correctamente", "success");
    } catch (err) {
      addToast(parseError(err, "No se pudo resolver la disputa"), "error");
    } finally {
      setResolveBusy("");
    }
  };

  const releaseFunds = async () => {
    if (!order) return;
    setReleaseBusy(true);
    try {
      await releaseOrder(order.id);
      await load();
    } catch (err) {
      window.alert(err?.response?.data?.message || "No se pudo liberar el pago");
    } finally {
      setReleaseBusy(false);
    }
  };

  const submitRating = async (e) => {
    e.preventDefault();
    if (!order) return;
    setRatingBusy(true);
    setRatingError("");
    try {
      await rateOrder(order.id, {
        score: Number(ratingForm.score),
        comment: ratingForm.comment,
      });
      await load();
    } catch (err) {
      setRatingError(err?.response?.data?.message || "No pudimos registrar tu calificaciÃ³n");
    } finally {
      setRatingBusy(false);
    }
  };

  const formatDateTime = (value) => {
    if (!value) return null;
    try {
      const parsed = new Date(value);
      if (Number.isNaN(parsed.getTime())) return null;
      return parsed.toLocaleString("es-CL");
    } catch {
      return null;
    }
  };

  const ratingStars = (value) => {
    const total = 5;
    const normalized = Math.max(0, Math.min(total, Math.round(Number(value) || 0)));
    return "?".repeat(normalized) + "?".repeat(total - normalized);
  };

  const formatCurrency = (value) =>
    (Number(value) || 0).toLocaleString("es-CL", {
      style: "currency",
      currency: "CLP",
      minimumFractionDigits: 0,
    });

  const renderFeeBreakdown = () => {
    const bd = order?.fee_breakdown;
    if (!bd) return null;
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs uppercase font-semibold text-slate-500">Desglose de precios</p>
            <p className="text-[11px] text-slate-500">
              Comisi?n 5% + IVA 19% aplicado sobre la comisi?n.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowFees((v) => !v)}
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            {showFees ? "Ocultar" : "Ver detalle"}
          </button>
        </div>
        {showFees && (
          <div className="mt-3 space-y-1 text-sm text-slate-700">
            <div className="flex justify-between">
              <span>Precio cat?logo</span>
              <span className="font-semibold">{formatCurrency(bd.base_amount ?? order?.total_clp)}</span>
            </div>
            <div className="flex justify-between">
              <span>Comisi?n (5%)</span>
              <span>{formatCurrency(bd.commission)}</span>
            </div>
            <div className="flex justify-between">
              <span>IVA 19% de la comisi?n</span>
              <span>{formatCurrency(bd.commission_iva)}</span>
            </div>
            <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
              <span>Total con cargos</span>
              <span>{formatCurrency(order?.total_clp ?? bd.total)}</span>
            </div>
          </div>
        )}
      </div>
    );
  };
  const renderDisputeBlock = () => {
    if (!order?.dispute) return null;
    const { dispute } = order;
    const statusText = {
      OPEN: "open",
      BUYER_WIN: "buyer_win",
      SELLER_WIN: "seller_win",
      CANCELLED: "cancelled",
    }[dispute.status] || dispute.status;
    const moderator =
      dispute.moderator ||
      (dispute.moderator_id
        ? {
            id: dispute.moderator_id,
            name: dispute.moderator_name || null,
            joined_at: dispute.moderator_joined_at || null,
          }
        : null);
    const moderatorName =
      moderator?.name ||
      dispute.moderator_name ||
      (moderator?.id ? `#${String(moderator.id).slice(0, 8)}` : "Moderador asignado");
    const moderatorSince = formatDateTime(moderator?.joined_at || dispute.moderator_joined_at);
    const showDecisionButtons = canResolveDispute && dispute.status === "OPEN";
    return (
      <div className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <p className="font-semibold">Disputa activa</p>
            <p className="text-xs text-amber-700">Motivo: {dispute.reason || "sin_detalle"}</p>
          </div>
          <span className="text-[11px] font-semibold uppercase">{statusText}</span>
        </div>
        {moderator ? (
          <div className="rounded border border-emerald-200 bg-white px-3 py-2 text-xs text-emerald-800">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Moderador a cargo
              </span>
              <span className="font-semibold text-slate-900">{moderatorName}</span>
              {isAssignedModerator && (
                <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                  TÃº estÃ¡s a cargo
                </span>
              )}
            </div>
            {moderatorSince && (
              <p className="mt-1 text-[11px] text-emerald-700">Se uniÃ³ al chat el {moderatorSince}</p>
            )}
          </div>
        ) : (
          <div className="rounded border border-dashed border-amber-200 bg-white px-3 py-2 text-xs text-amber-700">
            AÃºn no se asigna un moderador. El primero que se una al chat quedarÃ¡ como responsable y se mostrarÃ¡ aquÃ­.
          </div>
        )}
        {dispute.resolution && (
          <p>
            <span className="font-semibold">ResoluciÃ³n:</span> {dispute.resolution}
          </p>
        )}
        {isSupportUser && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Link
              to={`/admin/disputas?dispute_id=${dispute.id}`}
              className="font-semibold text-blue-700 hover:underline"
            >
              Abrir en panel de disputas
            </Link>
            {moderator && !isAssignedModerator && (
              <span className="inline-flex items-center rounded-full bg-slate-200 px-2 py-0.5 font-semibold text-slate-600">
                A cargo: {moderatorName}
              </span>
            )}
          </div>
        )}
        {canJoinAsModerator && (
          <button
            type="button"
            onClick={joinAsModerator}
            disabled={joinBusy}
            className="px-3 py-1 rounded bg-blue-600 text-white text-xs"
          >
            {joinBusy ? "Uniendo..." : "Unirme como moderador"}
          </button>
        )}
        {showDecisionButtons && (
          <div className="mt-2 border-t border-amber-100 pt-2 space-y-2">
            <p className="text-xs text-amber-700">
              {isAssignedModerator
                ? "EstÃ¡s a cargo de esta disputa. Decide el resultado solo despuÃ©s de revisar el chat y las evidencias."
                : "Solo un administrador puede forzar la resoluciÃ³n si el moderador asignado no estÃ¡ disponible."}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={resolveBusy === "buyer_win"}
                onClick={() => resolveDisputeAction("buyer_win")}
                className="inline-flex items-center rounded bg-rose-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
              >
                {resolveBusy === "buyer_win" ? "Resolviendo..." : "Reembolso al comprador"}
              </button>
              <button
                type="button"
                disabled={resolveBusy === "seller_win"}
                onClick={() => resolveDisputeAction("seller_win")}
                className="inline-flex items-center rounded bg-emerald-600 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
              >
                {resolveBusy === "seller_win" ? "Resolviendo..." : "Liberar saldo al vendedor"}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderBuyerActions = () => (
    <div className="flex flex-wrap gap-2">
      {["PAID_HELD", "DELIVERY_IN_PROGRESS", "DELIVERED_BY_SELLER"].includes(order.status) && (
        <button
          type="button"
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
          onClick={handleConfirmReception}
        >
          Confirmar recepción
        </button>
      )}
      {["PAID_HELD", "DELIVERY_IN_PROGRESS", "DELIVERED_BY_SELLER"].includes(order.status) && !order.dispute && (
        <button
          type="button"
          className="bg-white border px-4 py-2 rounded-lg hover:bg-slate-50 disabled:opacity-60"
          onClick={handleOpenDispute}
        >
          Abrir disputa
        </button>
      )}
    </div>
  );

  const renderSellerActions = () => (
    <div className="flex flex-wrap gap-2">
      {order.status === "PAID_HELD" && (
        <button
          type="button"
          className="bg-white border px-4 py-2 rounded-lg hover:bg-slate-50 disabled:opacity-60"
          onClick={handleStartDelivery}
        >
          Iniciar entrega
        </button>
      )}
      {order.status === "DELIVERY_IN_PROGRESS" && (
        <button
          type="button"
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
          onClick={handleDeliver}
        >
          Marcar entrega
        </button>
      )}
    </div>
  );

  const renderSupportActions = () => (
    <div className="flex flex-wrap gap-2">
      {order.status === "CONFIRMED_BY_BUYER" && (
        <button
          type="button"
          className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-500 disabled:opacity-60"
          onClick={releaseFunds}
          disabled={releaseBusy}
        >
          {releaseBusy ? "Liberando..." : "Liberar pago (admin)"}
        </button>
      )}
      {canJoinAsModerator && (
        <button
          type="button"
          onClick={joinAsModerator}
          disabled={joinBusy}
          className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-500 disabled:opacity-60"
        >
          {joinBusy ? "Uniendo..." : "Aceptar disputa / moderar"}
        </button>
      )}
      {canResolveDispute && order?.dispute?.status === "OPEN" && (
        <>
          <button
            type="button"
            disabled={resolveBusy === "buyer_win"}
            onClick={() => resolveDisputeAction("buyer_win")}
            className="bg-rose-600 text-white px-4 py-2 rounded-lg hover:bg-rose-500 disabled:opacity-60"
          >
            {resolveBusy === "buyer_win" ? "Resolviendo..." : "Reembolso al comprador"}
          </button>
          <button
            type="button"
            disabled={resolveBusy === "seller_win"}
            onClick={() => resolveDisputeAction("seller_win")}
            className="bg-emerald-600 text-white px-4 py-2 rounded-lg hover:bg-emerald-500 disabled:opacity-60"
          >
            {resolveBusy === "seller_win" ? "Resolviendo..." : "Liberar saldo al vendedor"}
          </button>
        </>
      )}
    </div>
  );

  const renderRating = () => {
    if (!order?.viewer_can_rate) return null;
    return (
      <form onSubmit={submitRating} className="mt-8 rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <h3 className="text-lg font-semibold text-slate-900">Calificar la orden</h3>
        {ratingError && <p className="text-sm text-rose-600">{ratingError}</p>}
        <div className="flex items-center gap-2">
          <label className="text-sm font-medium text-slate-700">PuntuaciÃ³n</label>
          <select
            value={ratingForm.score}
            onChange={(e) => setRatingForm((p) => ({ ...p, score: e.target.value }))}
            className="rounded border border-slate-300 px-3 py-1 text-sm"
          >
            {[1, 2, 3, 4, 5].map((n) => (
              <option key={n} value={n}>
                {n} - {ratingStars(n)}
              </option>
            ))}
          </select>
        </div>
        <textarea
          rows={3}
          value={ratingForm.comment}
          onChange={(e) => setRatingForm((p) => ({ ...p, comment: e.target.value }))}
          placeholder="Comentario (opcional)"
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
        <button
          type="submit"
          disabled={ratingBusy}
          className="bg-indigo-600 text-white px-4 py-2 rounded-lg text-sm font-semibold hover:bg-indigo-700 disabled:opacity-60"
        >
          {ratingBusy ? "Enviando..." : "Enviar calificaciÃ³n"}
        </button>
      </form>
    );
  };

  if (!order) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const listingImage = (() => {
    const raw = order.listing_image_url || "";
    if (!raw) return "https://source.unsplash.com/featured/400x300?gaming";
    if (raw.startsWith("/uploads")) return `${API_ORIGIN}${raw}`;
    return raw;
  })();

  const isBuyer = user && order && String(order.buyer_id) === String(user.id);
  const isSeller = user && order && String(order.seller_id) === String(user.id);

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Orden #{order.id}</h1>
          <p className="text-sm text-slate-500">Total: {order.total_clp?.toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</p>
          <p className="text-sm text-slate-500">Estado: {statusLabel}</p>
          {isSupportUser && <p className="text-xs text-amber-600">Tu rol: Moderador</p>}
        </div>
        <div className="text-sm text-slate-500">
          <p>Vendedor: {order.seller_name}</p>
          <p>Comprador: {order.buyer_name}</p>
        </div>
      </div>

      {renderDisputeBlock()}

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex gap-4">
          <img src={listingImage} alt={order.listing_title} className="w-36 h-24 object-cover rounded" />
          <div className="space-y-1 text-sm text-slate-700">
            <p className="text-xs uppercase text-slate-400">{order.listing_category || "Ãtem"}</p>
            <p className="font-semibold text-slate-900">{order.listing_title}</p>
            {order.delivery_payload?.note && <p className="text-xs text-slate-500">Nota: {order.delivery_payload.note}</p>}
            <p>Precio catÃ¡logo: {order.total_clp?.toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900">Acciones</h3>
          {isBuyer && renderBuyerActions()}
          {isSeller && renderSellerActions()}
          {isSupportUser && renderSupportActions()}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-sm font-semibold text-slate-900">Chat de la orden</h3>
            {msgLoading && <span className="text-xs text-slate-400">Cargando...</span>}
          </div>
          {msgError && <p className="text-sm text-rose-600">{msgError}</p>}
          <div ref={msgListRef} className="flex-1 min-h-[180px] max-h-80 overflow-y-auto space-y-3 pr-2">
            {messages.map((msg) => (
              <div key={msg.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                <div className="flex items-center justify-between text-xs text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-700">{msg.sender_name || msg.sender_id}</span>
                    {msg.is_moderator && (
                      <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                        Moderador
                      </span>
                    )}
                  </div>
                  <span>{new Date(msg.created_at).toLocaleString("es-CL")}</span>
                </div>
                {msg.body && <p className="text-slate-700">{msg.body}</p>}
                {msg.image_url && (
                  <img src={msg.image_url.startsWith("/uploads") ? `${API_ORIGIN}${msg.image_url}` : msg.image_url} alt="Adjunto" className="mt-2 max-h-48 rounded" />
                )}
              </div>
            ))}
          </div>
          <form onSubmit={handleSendMessage} className="mt-3 space-y-2">
            <textarea
              rows={2}
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder="Escribe un mensaje"
              className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
            />
            <div className="flex items-center gap-2">
              <input type="file" accept="image/*" onChange={(e) => setMsgFile(e.target.files?.[0] || null)} />
              <button
                type="submit"
                className="ml-auto rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Enviar
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Pagos y seguridad</h3>
          <p className="text-sm text-slate-600">
            Pago recibido correctamente. Los fondos estÃ¡n en escrow mientras el vendedor entrega tu pedido.
          </p>
          {order?.dispute?.status && <p className="text-sm text-amber-700">Disputa: {order.dispute.status}</p>}
          {renderFeeBreakdown()}
          {renderRating()}
        </div>
      </div>

      <ActionModal
        open={confirmModal.open}
        title={confirmModal.title || ""}
        description={confirmModal.description}
        onCancel={() => setConfirmModal({ open: false })}
        onConfirm={async () => {
          if (!confirmModal.action) {
            setConfirmModal({ open: false });
            return;
          }
          setConfirmModal((prev) => ({ ...prev, busy: true, error: null }));
          try {
            await confirmModal.action();
            setConfirmModal({ open: false });
          } catch (err) {
            setConfirmModal((prev) => ({ ...prev, busy: false, error: parseError(err) }));
          }
        }}
        confirmLabel={confirmModal.confirmLabel}
        cancelLabel={confirmModal.cancelLabel}
        tone={confirmModal.tone || "primary"}
        busy={confirmModal.busy}
        error={confirmModal.error}
        disableConfirm={confirmModal.disableConfirm}
      >
        {confirmModal.content}
      </ActionModal>

      <ActionModal
        open={disputeModal.open}
        title="Abrir disputa"
        description="Describe el motivo de tu disputa."
        onCancel={() => setDisputeModal({ open: false, reason: "", busy: false, error: null })}
        onConfirm={submitDispute}
        busy={disputeModal.busy}
        error={disputeModal.error}
      >
        <textarea
          rows={3}
          value={disputeModal.reason}
          onChange={(e) => setDisputeModal((prev) => ({ ...prev, reason: e.target.value }))}
          className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
        />
      </ActionModal>
    </div>
  );
}
