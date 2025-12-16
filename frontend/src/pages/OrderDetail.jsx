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
import Card, { CardBody, CardHeader, CardTitle } from "../components/ui/Card";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";
import UserStatusBadge from "../components/UserStatusBadge";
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

const DISPUTE_STATUSES = {
  OPEN: "OPEN",
  BUYER_WIN: "BUYER_WIN",
  SELLER_WIN: "SELLER_WIN",
  CANCELLED: "CANCELLED",
};

const statusBadgeVariant = {
  CREATED: "neutral",
  PAYMENT_PENDING: "warning",
  PAID_HELD: "warning",
  DELIVERY_IN_PROGRESS: "neutral",
  DELIVERED_BY_SELLER: "neutral",
  CONFIRMED_BY_BUYER: "success",
  RELEASED: "success",
  DISPUTED: "danger",
  REFUNDED: "danger",
  CANCELLED: "danger",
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
    const renderedChildren = typeof children === "function" ? children() : children;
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
        {renderedChildren && <div className="text-sm text-slate-600">{renderedChildren}</div>}
        {error && (
          <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-600">{error}</div>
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
  const [sellerEvidence, setSellerEvidence] = useState(null);
  const [evidencePreview, setEvidencePreview] = useState(null);
  const [refreshBusy, setRefreshBusy] = useState(false);
  const msgListRef = useRef(null);
  const navigate = useNavigate();
  const { user, refreshCurrentUser } = useAuth();
  const { addToast } = useToast();

  const dispute = order?.dispute || order?.active_dispute || null;
  const disputeModerator =
    dispute?.moderator ||
    (dispute?.moderator_id
      ? {
          id: dispute.moderator_id,
          name: dispute.moderator_name || null,
          joined_at: dispute.moderator_joined_at || null,
        }
      : null);
  const disputeModeratorId = disputeModerator?.id || null;
  const disputeStatus = useMemo(
    () => (dispute?.status ? String(dispute.status).toUpperCase() : null),
    [dispute?.status]
  );
  const hasAssignedModerator = Boolean(disputeModeratorId);
  const isAssignedModerator =
    Boolean(disputeModeratorId && user?.id && String(disputeModeratorId) === String(user.id));
  const parseError = (err, fallback = "No pudimos completar la accion. Intentalo otra vez.") =>
    err?.response?.data?.message || err?.message || fallback;
  // FIN CAMBIO CORRECCION DE ORTOGRAFiA

  const isSupportUser = useMemo(() => {
    if (!user) return false;
    return (
      user.role === "admin" ||
      user.role === "moderator" ||
      user.isSuperadmin ||
      order?.viewer_role === "moderator"
    );
  }, [user, order?.viewer_role]);
  const isBuyer = Boolean(user && order && String(order.buyer_id) === String(user.id));
  const isSeller = Boolean(user && order && String(order.seller_id) === String(user.id));
  const buyerId = order?.buyer_id || order?.buyerId;
  const sellerId = order?.seller_id || order?.sellerId;
  const sellerMarkedDelivery = ["DELIVERED_BY_SELLER", "CONFIRMED_BY_BUYER", "RELEASED"].includes(
    order?.status || ""
  );
  const shouldShowConfirmButton =
    isBuyer && ["PAID_HELD", "DELIVERY_IN_PROGRESS", "DELIVERED_BY_SELLER"].includes(order?.status || "");
  const canConfirmReception = isBuyer && sellerMarkedDelivery && order?.status === "DELIVERED_BY_SELLER";
  // Visibilidad de montos segun rol
  const showBuyerAmounts = isSupportUser || isBuyer;
  const showSellerAmounts = isSupportUser || isSeller;

  const canJoinAsModerator = useMemo(() => {
    if (!isSupportUser) return false;
    if (!disputeStatus) return false;
    return disputeStatus === DISPUTE_STATUSES.OPEN && !hasAssignedModerator;
  }, [isSupportUser, disputeStatus, hasAssignedModerator]);

  const canResolveDisputeFromOrder = useMemo(() => {
    if (!dispute || !disputeStatus) return false;
    if (!["OPEN", "IN_REVIEW"].includes(disputeStatus)) return false;
    if (!isSupportUser) return false;
    if (user?.id && disputeModeratorId && String(disputeModeratorId) === String(user.id)) return true;
    return Boolean(user?.isSuperadmin || user?.role === "admin");
  }, [dispute, disputeStatus, isSupportUser, disputeModeratorId, user?.id, user?.isSuperadmin, user?.role]);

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
  const loadOrder = async ({ silent = false } = {}) => {
    if (!id) return;
    if (!silent) setLoading(true);
    try {
      const { data } = await getOrderDetail(id);
      setOrder(data);
      setSellerEvidence(evidenceFromOrder(data));
      if (data?.delivery_payload?.note) setDeliveryNote(data.delivery_payload.note);
    } catch (err) {
      if (!silent) {
        setOrder(null);
        setSellerEvidence(null);
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };
  const loadMessages = async () => {
    if (!order) return;
    setMsgLoading(true);
    setMsgError("");
    try {
      const shouldIncludeEvidence = Boolean(order?.dispute && isSupportUser);
      const { data } = await listOrderMessages(order.id, { includeEvidence: shouldIncludeEvidence });
      const parsedMessages = Array.isArray(data) ? data : data?.messages || [];
      setMessages(parsedMessages);
      if (!Array.isArray(data) && data?.seller_evidence) {
        const normalized = normalizeEvidence(data.seller_evidence);
        if (normalized) setSellerEvidence(normalized);
      } else if (shouldIncludeEvidence) {
        setSellerEvidence((prev) => prev || evidenceFromOrder(order));
      }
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

  useEffect(() => {
    loadOrder();
  }, [id]);

  useEffect(() => {
    if (!order) return;
    markOrderRead(order.id).catch(() => {});
    loadMessages();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  // Polling ligero para mantener orden y chat actualizados sin F5
  useEffect(() => {
    const finalStates = new Set(["CANCELLED", "REFUNDED", "RELEASED"]);
    if (!order || finalStates.has(order.status)) return undefined;
    const intervalId = setInterval(() => {
      loadOrder({ silent: true });
      loadMessages();
    }, 9000);
    return () => clearInterval(intervalId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id, order?.status]);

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
      await loadOrder({ silent: true });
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
      description: "Notificaremos al comprador y quedara registro en el chat.",
      action: async () => {
        await startDelivery(order.id);
        await loadOrder({ silent: true });
      },
    });
  };

  const handleDeliver = async () => {
    if (!order) return;
    setConfirmModal({
      open: true,
      title: "Marcar entrega",
      description: "Envia un mensaje de entrega y archivos si es necesario.",
      mode: "deliver",
      action: async () => {
        const files = deliveryFiles;
        const note = deliveryNote;
        setConfirmModal((prev) => ({ ...prev, busy: true, error: null }));
        try {
          await deliverOrder(order.id, { files, note });
          await loadOrder({ silent: true });
          setDeliveryFiles([]);
          setDeliveryNote("");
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
    if (!canConfirmReception) {
      addToast("Podras confirmar la recepcion cuando el vendedor marque la entrega.", "info");
      return;
    }
    setConfirmModal({
      open: true,
      title: "Confirmar recepcion",
      description: "Esto liberara el pago al vendedor tras la validacion.",
      action: async () => {
        await confirmOrder(order.id);
        await loadOrder({ silent: true });
        await refreshCurrentUser();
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
      await loadOrder({ silent: true });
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
      await loadOrder({ silent: true });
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
        ? "Resolveras a favor del comprador y se reembolsara el pago. Confirmas?"
        : "Resolveras a favor del vendedor y se liberara el pago. Confirmas?";
    if (!window.confirm(confirmText)) return;
    const note = window.prompt("Describe brevemente tu decision (opcional):", "") || "";
    setResolveBusy(decision);
    try {
      await resolveDispute(order.dispute.id, {
        decision,
        resolution_note: note.trim() || undefined,
      });
      await loadOrder({ silent: true });
      await refreshCurrentUser();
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
      await loadOrder({ silent: true });
      await refreshCurrentUser();
    } catch (err) {
      window.alert(err?.response?.data?.message || "No se pudo liberar el pago");
    } finally {
      setReleaseBusy(false);
    }
  };

  const refreshAll = async () => {
    setRefreshBusy(true);
    try {
      await loadOrder({ silent: true });
      await loadMessages();
      await refreshCurrentUser();
    } catch (err) {
      console.warn("No se pudo refrescar la orden", err);
    } finally {
      setRefreshBusy(false);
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
      await loadOrder({ silent: true });
    } catch (err) {
      setRatingError(err?.response?.data?.message || "No pudimos registrar tu calificacion");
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

  const normalizeEvidence = (raw) => {
    if (!raw) return null;
    const textCandidates = [
      raw.text,
      raw.note,
      raw.delivery_note,
      raw?.payload?.note,
      raw?.payload?.text,
      raw?.delivery_payload?.note,
      raw?.delivery_payload?.text,
      typeof raw === "string" ? raw : null,
    ];
    const text = textCandidates.find((t) => typeof t === "string" && t.trim().length > 0);
    const imagesSrc = Array.isArray(raw.images)
      ? raw.images
      : Array.isArray(raw.delivery_files)
      ? raw.delivery_files
      : Array.isArray(raw.files)
      ? raw.files
      : [];
    const images = imagesSrc
      .filter(Boolean)
      .map((img) => ({
        id: img.id || img.file_url || img.url,
        url: img.url || img.file_url,
        type: img.type || img.file_type || null,
        created_at: img.created_at || null,
      }))
      .filter((img) => img.url);
    const createdAt =
      raw.created_at || images[0]?.created_at || raw.delivery_started_at || raw.updated_at || null;
    const hasEvidence = Boolean((text && text.trim().length > 0) || images.length > 0);
    return hasEvidence ? { text: text ? text.trim() : null, images, created_at: createdAt } : null;
  };

  const evidenceFromOrder = (data) =>
    normalizeEvidence(
      data?.seller_evidence || {
        delivery_payload: data?.delivery_payload,
        images: data?.delivery_files || [],
        delivery_started_at: data?.delivery_started_at,
        updated_at: data?.updated_at,
      }
    );

  const resolveEvidenceUrl = (url) => {
    if (!url) return "";
    if (url.startsWith("/uploads")) return `${API_ORIGIN}${url}`;
    return url;
  };

  const ratingStars = (value) => {
    const total = 5;
    const normalized = Math.max(0, Math.min(total, Math.round(Number(value) || 0)));
    return "*".repeat(normalized) + ".".repeat(total - normalized);
  };

  const formatCurrency = (value) =>
    (Number(value) || 0).toLocaleString("es-CL", {
      style: "currency",
      currency: "CLP",
      minimumFractionDigits: 0,
    });

  const feeData = useMemo(() => {
    if (!order) return null;
    const src = order.fee_breakdown || {};
    const price_base = order.price_base ?? src.price_base ?? src.base_amount ?? null;
    const buyer_fee = order.buyer_fee ?? src.buyer_fee ?? src.commission_fee ?? src.commission ?? null;
    const buyer_fee_vat = order.buyer_fee_vat ?? src.buyer_fee_vat ?? src.commission_vat ?? src.commission_iva ?? null;
    const seller_fee = order.seller_fee ?? src.seller_fee ?? buyer_fee ?? null;
    const seller_fee_vat = order.seller_fee_vat ?? src.seller_fee_vat ?? buyer_fee_vat ?? null;
    const payment_gateway_fee = order.payment_gateway_fee ?? src.payment_gateway_fee ?? null;
    const buyer_total = order.buyer_total ?? src.buyer_total ?? src.total ?? order.total_clp ?? null;
    const seller_net_amount =
      order.seller_net_amount ??
      order.seller_amount ??
      src.seller_net_amount ??
      src.seller_amount ??
      src.base_amount ??
      null;
    const hasData = [
      price_base,
      buyer_fee,
      buyer_fee_vat,
      payment_gateway_fee,
      buyer_total,
      seller_net_amount,
    ].some((v) => v != null);
    return hasData
      ? {
          price_base,
          buyer_fee,
          buyer_fee_vat,
          seller_fee,
          seller_fee_vat,
          payment_gateway_fee,
          buyer_total,
          seller_net_amount,
        }
      : null;
  }, [order]);

  const renderFeeBreakdown = () => {
    const bd = feeData;
    if (!bd) return null;
    if (!showBuyerAmounts && !showSellerAmounts) return null;
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase text-slate-500">Desglose de precios</p>
            <p className="text-[11px] text-slate-500">
              Comision comprador y vendedor 5%, IVA 19% sobre comisiones, cargo Webpay 3% asumido por comprador.
            </p>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="text-xs"
            onClick={() => setShowFees((v) => !v)}
          >
            {showFees ? "Ocultar" : "Ver detalle"}
          </Button>
        </div>
        {showFees && (
          <div className="mt-3 grid gap-4 text-sm text-slate-700 md:grid-cols-2">
            {showBuyerAmounts && (
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-500">Para el comprador</p>
                <div className="flex justify-between">
                  <span>Precio catalogo</span>
                  <span className="font-semibold">{formatCurrency(bd.price_base)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Comision Project G (5%)</span>
                  <span>{formatCurrency(bd.buyer_fee)}</span>
                </div>
                <div className="flex justify-between">
                  <span>IVA 19% comision</span>
                  <span>{formatCurrency(bd.buyer_fee_vat)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cargo Webpay 3%</span>
                  <span>{formatCurrency(bd.payment_gateway_fee)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                  <span>Total a pagar</span>
                  <span>{formatCurrency(bd.buyer_total)}</span>
                </div>
              </div>
            )}
            {showSellerAmounts && (
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase text-slate-500">Para el vendedor</p>
                <div className="flex justify-between">
                  <span>Precio catalogo</span>
                  <span className="font-semibold">{formatCurrency(bd.price_base)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Comision Project G (5%)</span>
                  <span>{formatCurrency(bd.seller_fee)}</span>
                </div>
                <div className="flex justify-between">
                  <span>IVA 19% comision</span>
                  <span>{formatCurrency(bd.seller_fee_vat)}</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                  <span>Neto vendedor</span>
                  <span>{formatCurrency(bd.seller_net_amount)}</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };
  const renderSellerEvidence = () => {
    if (!order?.dispute || !isSupportUser) return null;
    const evidence = sellerEvidence;
    const hasImages = Boolean(evidence?.images?.length);
    const createdAt = formatDateTime(evidence?.created_at);
    return (
      <Card className="border-amber-200 bg-amber-50">
        <CardBody className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold uppercase text-amber-700">Evidencia del vendedor</p>
              <p className="text-sm text-amber-800">Capturada al marcar la entrega</p>
            </div>
            {createdAt && <span className="text-[11px] font-semibold text-amber-700">Subida el {createdAt}</span>}
          </div>
          {evidence ? (
            <>
              {evidence.text && (
                <div className="rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm text-slate-800">
                  {evidence.text}
                </div>
              )}
              {hasImages ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {evidence.images.map((img) => (
                    <button
                      type="button"
                      key={img.id || img.url}
                      className="group overflow-hidden rounded border border-slate-200 bg-white"
                      onClick={() => setEvidencePreview(resolveEvidenceUrl(img.url))}
                    >
                      <img
                        src={resolveEvidenceUrl(img.url)}
                        alt="Evidencia"
                        className="h-24 w-full object-cover transition group-hover:scale-105"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-slate-600">No hay imagenes adjuntas.</p>
              )}
            </>
          ) : (
            <p className="text-sm text-slate-600">
              El vendedor no ha subido evidencia vinculada a esta entrega.
            </p>
          )}
        </CardBody>
      </Card>
    );
  };
  const renderDisputeBlock = () => {
    if (!order?.dispute) return null;
    const { dispute } = order;
    const statusText =
      {
        OPEN: "OPEN",
        BUYER_WIN: "BUYER_WIN",
        SELLER_WIN: "SELLER_WIN",
        CANCELLED: "CANCELLED",
      }[disputeStatus] || disputeStatus;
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
    const showDecisionButtons = canResolveDisputeFromOrder;
    return (
      <Card className="border-amber-200 bg-amber-50">
        <CardBody className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold text-amber-900">Disputa activa</p>
              <p className="text-xs text-amber-700">Motivo: {dispute.reason || "sin_detalle"}</p>
            </div>
            <Badge variant="warning" className="uppercase">{statusText}</Badge>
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
                    Tu estas a cargo
                  </span>
                )}
              </div>
              {moderatorSince && (
                <p className="mt-1 text-[11px] text-emerald-700">Se unio al chat el {moderatorSince}</p>
              )}
            </div>
          ) : (
            <div className="rounded border border-dashed border-amber-200 bg-white px-3 py-2 text-xs text-amber-700">
              Aun no se asigna un moderador. El primero que se una al chat quedara como responsable y se mostrara aqui.
            </div>
          )}
          {dispute.resolution && (
            <p className="text-sm text-amber-800">
              <span className="font-semibold">Resolucion:</span> {dispute.resolution}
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
        <Button variant="primary" size="sm" onClick={joinAsModerator} disabled={joinBusy}>
          {joinBusy ? "Uniendo..." : "Unirme como moderador"}
        </Button>
      )}
      {showDecisionButtons && (
        <div className="mt-2 border-t border-amber-100 pt-2 space-y-2">
          <p className="text-xs text-amber-700">
            {isAssignedModerator
              ? "Estas a cargo de esta disputa. Decide el resultado solo despues de revisar el chat y las evidencias."
              : "Solo un administrador puede forzar la resolucion si el moderador asignado no esta disponible."}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  disabled={resolveBusy === "buyer_win"}
                  onClick={() => resolveDisputeAction("buyer_win")}
                >
                  {resolveBusy === "buyer_win" ? "Resolviendo..." : "Reembolso al comprador"}
                </Button>
                <Button
                  type="button"
                  variant="success"
                  size="sm"
                  disabled={resolveBusy === "seller_win"}
                  onClick={() => resolveDisputeAction("seller_win")}
                  className="bg-emerald-600 hover:bg-emerald-500"
                >
                  {resolveBusy === "seller_win" ? "Resolviendo..." : "Liberar saldo al vendedor"}
                </Button>
              </div>
            </div>
          )}
        </CardBody>
      </Card>
    );
  };
  const renderBuyerActions = () => (
    <div className="flex flex-wrap gap-2">
      {shouldShowConfirmButton && (
        <div className="flex flex-col gap-1">
          <Button type="button" variant="primary" onClick={handleConfirmReception} disabled={!canConfirmReception}>
            Confirmar recepcion
          </Button>
          {!canConfirmReception && (
            <p className="text-xs text-slate-500">
              Podras confirmar la recepcion cuando el vendedor haya marcado el pedido como entregado.
            </p>
          )}
        </div>
      )}
      {["PAID_HELD", "DELIVERY_IN_PROGRESS", "DELIVERED_BY_SELLER"].includes(order.status) && !order.dispute && (
        <Button type="button" variant="secondary" onClick={handleOpenDispute}>
          Abrir disputa
        </Button>
      )}
    </div>
  );

  const renderSellerActions = () => (
    <div className="flex flex-wrap gap-2">
      {order.status === "PAID_HELD" && (
        <Button type="button" variant="secondary" onClick={handleStartDelivery}>
          Iniciar entrega
        </Button>
      )}
      {order.status === "DELIVERY_IN_PROGRESS" && (
        <Button type="button" variant="primary" onClick={handleDeliver}>
          Marcar entrega
        </Button>
      )}
    </div>
  );

  const renderSupportActions = () => (
    <div className="flex flex-wrap gap-2">
      {order.status === "CONFIRMED_BY_BUYER" && (
        <Button type="button" variant="success" onClick={releaseFunds} disabled={releaseBusy}>
          {releaseBusy ? "Liberando..." : "Liberar pago (admin)"}
        </Button>
      )}
      {canJoinAsModerator && (
        <Button type="button" variant="primary" onClick={joinAsModerator} disabled={joinBusy}>
          {joinBusy ? "Uniendo..." : "Aceptar disputa / moderar"}
        </Button>
      )}
    </div>
  );

  const renderRating = () => {
    if (!order?.viewer_can_rate) return null;
    return (
      <Card>
        <CardBody className="space-y-3">
          <h3 className="text-lg font-semibold text-slate-900">Calificar la orden</h3>
          {ratingError && <p className="text-sm text-rose-600">{ratingError}</p>}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <label className="text-sm font-medium text-slate-700">Puntuacion</label>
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
          <Button type="submit" onClick={submitRating} disabled={ratingBusy}>
            {ratingBusy ? "Enviando..." : "Enviar calificacion"}
          </Button>
        </CardBody>
      </Card>
    );
  };
  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="flex flex-col items-center gap-3 py-12 text-center text-slate-600">
        <p>No pudimos cargar la orden.</p>
        <Button variant="secondary" onClick={() => navigate(-1)}>
          Volver
        </Button>
      </div>
    );
  }

  const listingImage = (() => {
    const raw = order.listing_image_url || "";
    if (!raw) return "https://source.unsplash.com/featured/400x300?gaming";
    if (raw.startsWith("/uploads")) return `${API_ORIGIN}${raw}`;
    return raw;
  })();
  const headerAmountLabel =
    isSeller && !isSupportUser ? "Neto vendedor" : showBuyerAmounts ? "Total a pagar" : "Total";
  const headerAmountValue =
    isSeller && !isSupportUser
      ? feeData?.seller_net_amount ??
        order.seller_net_amount ??
        order.seller_amount ??
        order.price_base ??
        order.total_clp ??
        0
      : feeData?.buyer_total ?? order.buyer_total ?? order.total_clp ?? order.total ?? 0;

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs uppercase text-slate-500">Orden</p>
            <CardTitle className="text-2xl text-slate-900">#{order.id}</CardTitle>
            <p className="text-sm text-slate-500">
              {headerAmountLabel}: {formatCurrency(headerAmountValue)} . Estado: {statusLabel}
            </p>
            {isSupportUser && <p className="text-xs text-amber-600">Tu rol: Moderador</p>}
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={statusBadgeVariant[order.status] || "neutral"}>{statusLabel}</Badge>
            <Button
              size="sm"
              variant="secondary"
              onClick={refreshAll}
              disabled={refreshBusy}
              className="text-xs"
            >
              {refreshBusy ? "Actualizando..." : "Actualizar"}
            </Button>
          </div>
        </CardHeader>
        <CardBody className="flex flex-col justify-between gap-2 text-sm text-slate-600 sm:flex-row sm:items-center">
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-800">Vendedor: {order.seller_name}</p>
              {sellerId && <UserStatusBadge userId={sellerId} />}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-slate-800">Comprador: {order.buyer_name}</p>
              {buyerId && <UserStatusBadge userId={buyerId} />}
            </div>
          </div>
        </CardBody>
      </Card>

      {renderDisputeBlock()}

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardBody className="flex flex-col gap-4 sm:flex-row">
            <img src={listingImage} alt={order.listing_title} className="h-28 w-40 rounded object-cover" />
            <div className="space-y-2 text-sm text-slate-700">
              <p className="text-xs uppercase text-slate-400">{order.listing_category || "item"}</p>
              <p className="text-lg font-semibold text-slate-900">{order.listing_title}</p>
              {order.delivery_payload?.note && (
                <p className="text-xs text-slate-500">Nota de entrega: {order.delivery_payload.note}</p>
              )}
              <p className="text-sm font-semibold text-slate-900">
                Precio catalogo: {formatCurrency(feeData?.price_base ?? order.price_base ?? order.total_clp)}
              </p>
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="space-y-3">
            <h3 className="text-sm font-semibold text-slate-900">Acciones</h3>
            {isBuyer && renderBuyerActions()}
            {isSeller && renderSellerActions()}
            {isSupportUser && renderSupportActions()}
          </CardBody>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <Card className="h-full">
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="text-base">Chat de la orden</CardTitle>
            {msgLoading && <span className="text-xs text-slate-400">Cargando...</span>}
          </CardHeader>
          <CardBody className="flex h-full flex-col gap-3">
            {msgError && <p className="text-sm text-rose-600">{msgError}</p>}
            <div ref={msgListRef} className="min-h-[200px] max-h-80 flex-1 space-y-3 overflow-y-auto pr-2">
              {messages.map((msg) => (
                <div key={msg.id} className="rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-700">{msg.sender_name || msg.sender_id}</span>
                      {msg.is_moderator && (
                        <Badge variant="success" className="text-[10px]">
                          Moderador
                        </Badge>
                      )}
                    </div>
                    <span>{new Date(msg.created_at).toLocaleString("es-CL")}</span>
                  </div>
                  {msg.body && <p className="mt-1 text-slate-700">{msg.body}</p>}
                  {msg.image_url && (
                    <img
                      src={msg.image_url.startsWith("/uploads") ? `${API_ORIGIN}${msg.image_url}` : msg.image_url}
                      alt="Adjunto"
                      className="mt-2 max-h-48 rounded"
                    />
                  )}
                </div>
              ))}
            </div>
            <form onSubmit={handleSendMessage} className="space-y-2">
              <textarea
                rows={2}
                value={msgText}
                onChange={(e) => setMsgText(e.target.value)}
                placeholder="Escribe un mensaje"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setMsgFile(e.target.files?.[0] || null)}
                  className="text-sm"
                />
                <Button type="submit" className="ml-auto">
                  Enviar
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <div className="space-y-4">
          {renderSellerEvidence()}
          <Card>
            <CardBody className="space-y-3">
              <h3 className="text-sm font-semibold text-slate-900">Pagos y seguridad</h3>
              <p className="text-sm text-slate-600">
                Pago recibido correctamente. Los fondos estan en escrow mientras el vendedor entrega tu pedido.
              </p>
              {order?.dispute?.status && (
                <p className="text-sm text-amber-700">Disputa: {order.dispute.status}</p>
              )}
              {renderFeeBreakdown()}
            </CardBody>
          </Card>
          {renderRating()}
        </div>
      </div>

      {evidencePreview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 px-4">
          <button
            type="button"
            className="absolute inset-0"
            onClick={() => setEvidencePreview(null)}
            aria-label="Cerrar vista de evidencia"
          />
          <div className="relative max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-xl bg-white p-4 shadow-2xl">
            <button
              type="button"
              className="absolute right-2 top-2 rounded-full bg-slate-900 px-2 py-1 text-sm font-semibold text-white shadow"
              onClick={() => setEvidencePreview(null)}
            >
              ×
            </button>
            <img
              src={evidencePreview}
              alt="Evidencia de entrega"
              className="max-h-[80vh] w-full rounded object-contain"
            />
          </div>
        </div>
      )}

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
        {confirmModal.mode === "deliver" ? (
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-600">
              Detalle de entrega
              <textarea
                rows={3}
                value={deliveryNote}
                onChange={(e) => setDeliveryNote(e.target.value)}
                placeholder="Agrega instrucciones o evidencia textual"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>
            <div className="space-y-1">
              <p className="text-xs font-semibold text-slate-600">Evidencia (opcional)</p>
              <input
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => setDeliveryFiles(Array.from(e.target.files || []).slice(0, 3))}
              />
            </div>
          </div>
        ) : (
          confirmModal.content
        )}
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
