import React, { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { assignDisputeModerator, listDisputes, resolveDispute } from "../services/api";
import { useToast } from "../context/ToastContext";
import { useAuth } from "../context/AuthContext";
import Card, { CardBody } from "../components/ui/Card";
import Button from "../components/ui/Button";
import Badge from "../components/ui/Badge";

const statusFilters = [
  { value: "OPEN", label: "Abiertas" },
  { value: "ALL", label: "Todas" },
  { value: "BUYER_WIN", label: "Resueltas (comprador)" },
  { value: "SELLER_WIN", label: "Resueltas (vendedor)" },
  { value: "CANCELLED", label: "Canceladas" },
];

const disputeStatusMeta = {
  OPEN: { label: "Abierta", tone: "warning" },
  BUYER_WIN: { label: "Resuelta (comprador)", tone: "success" },
  SELLER_WIN: { label: "Resuelta (vendedor)", tone: "neutral" },
  CANCELLED: { label: "Cancelada", tone: "neutral" },
};

const orderStatusLabels = {
  CREATED: "Creada",
  PAYMENT_PENDING: "Pago pendiente",
  PAID_HELD: "Pago retenido",
  DELIVERY_IN_PROGRESS: "Entrega en curso",
  DELIVERED_BY_SELLER: "Entregado por vendedor",
  CONFIRMED_BY_BUYER: "Confirmado por comprador",
  RELEASED: "Pago liberado",
  DISPUTED: "En disputa",
  REFUNDED: "Reembolsado",
  CANCELLED: "Cancelada",
  FAILED: "Fallida",
};

const formatDate = (value) => {
  if (!value) return "--";
  try {
    return new Date(value).toLocaleString("es-CL");
  } catch {
    return value;
  }
};

export default function DisputesPanel() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const isSupportUser = Boolean(user?.role === "admin" || user?.role === "moderator" || user?.isSuperadmin);
  const [searchParams, setSearchParams] = useSearchParams();
  const [formStatus, setFormStatus] = useState(searchParams.get("status") || "OPEN");
  const [formDisputeId, setFormDisputeId] = useState(searchParams.get("dispute_id") || "");
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyAction, setBusyAction] = useState({ id: null, type: null });
  const [reloadFlag, setReloadFlag] = useState(0);

  const appliedStatus = searchParams.get("status") || "OPEN";
  const appliedDisputeId = searchParams.get("dispute_id") || "";
  const highlightedId = appliedDisputeId || "";
  const canForceResolve = Boolean(user?.isSuperadmin || user?.role === "admin");

  useEffect(() => {
    setFormStatus(appliedStatus);
    setFormDisputeId(appliedDisputeId);
  }, [appliedStatus, appliedDisputeId]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const params = {};
        if (appliedStatus && appliedStatus !== "ALL") params.status = appliedStatus;
        if (appliedDisputeId) params.dispute_id = appliedDisputeId;
        const { data } = await listDisputes(params);
        if (!active) return;
        setItems(Array.isArray(data) ? data : []);
      } catch (err) {
        if (!active) return;
        setError(err?.response?.data?.message || "No se pudieron cargar las disputas");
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
    setFormStatus("OPEN");
    setFormDisputeId("");
    setSearchParams({ status: "OPEN" });
  };

  const refreshList = () => setReloadFlag((flag) => flag + 1);
  const setBusy = (id, type) => setBusyAction({ id, type });
  const isBusy = (id, type) => busyAction.id === id && busyAction.type === type;

  const takeDispute = async (dispute) => {
    setBusy(dispute.id, "assign");
    try {
      await assignDisputeModerator(dispute.id);
      addToast("Disputa asignada correctamente", "success");
      refreshList();
    } catch (err) {
      addToast(err?.response?.data?.message || "No se pudo asignar la disputa", "error");
    } finally {
      setBusy(null, null);
    }
  };

  const resolve = async (dispute, decision) => {
    const confirmMessage =
      decision === "buyer_win"
        ? "¿Confirmas reembolsar al comprador en esta disputa?"
        : "¿Confirmas liberar el pago al vendedor en esta disputa?";
    if (!window.confirm(confirmMessage)) return;
    const note = window.prompt("Describe brevemente la decisión (opcional):", "") || "";
    setBusy(dispute.id, decision);
    try {
      await resolveDispute(dispute.id, { decision, resolution_note: note.trim() || undefined });
      addToast("Disputa actualizada", "success");
      refreshList();
    } catch (err) {
      addToast(err?.response?.data?.message || "No se pudo actualizar la disputa", "error");
    } finally {
      setBusy(null, null);
    }
  };

  const renderCard = (item) => {
    const statusOpen = String(item.status || "").toUpperCase() === "OPEN";
    const statusMeta = disputeStatusMeta[item.status] || disputeStatusMeta.OPEN;
    const orderStatusLabel = orderStatusLabels[item.order_status] || item.order_status;
    const isMine = item.moderator_id && user?.id && String(item.moderator_id) === String(user.id);
    const requiresAssignment = statusOpen && !item.moderator_id;
    const canAssign = statusOpen && isSupportUser;
    const canResolve = statusOpen && (canForceResolve || isMine);

    return (
      <Card
        key={item.id}
        className={
          highlightedId === item.id
            ? "border-amber-300 shadow-lg ring-2 ring-amber-200"
            : "border-slate-200 shadow-sm"
        }
      >
        <CardBody className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-400">Disputa</p>
              <p className="text-lg font-semibold text-slate-900">{item.id}</p>
              <p className="text-xs text-slate-500">Creada: {formatDate(item.created_at)}</p>
            </div>
            <Badge variant={statusMeta.tone}>{statusMeta.label}</Badge>
          </div>

          <div className="grid gap-3 text-sm text-slate-700 md:grid-cols-4">
            <div>
              <p className="text-xs uppercase text-slate-400">Orden</p>
              <p className="font-semibold text-slate-900">#{item.order_id}</p>
              <p className="text-xs text-slate-500">Estado: {orderStatusLabel}</p>
            </div>
            <div>
              <p className="text-xs uppercase text-slate-400">Moderación</p>
              {item.moderator_name ? (
                <p className="font-semibold text-slate-900">
                  {item.moderator_name} {isMine && <span className="text-xs text-blue-600">(tú)</span>}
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

          <div className="space-y-1 text-sm text-slate-700">
            <div>
              <span className="font-semibold">Motivo:</span> {item.reason}
            </div>
            {item.resolution && (
              <div>
                <span className="font-semibold">Resolución:</span> {item.resolution}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {requiresAssignment && (
              <span className="inline-flex items-center rounded bg-amber-100 px-2 py-1 font-semibold text-amber-800">
                Esperando que un moderador acepte el caso
              </span>
            )}
            {highlightedId === item.id && (
              <span className="inline-flex items-center rounded bg-indigo-50 px-2 py-1 font-semibold text-indigo-700">
                Filtro aplicado desde notificación
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <Link to={`/orden/${item.order_id}`} className="inline-flex">
              <Button size="sm" variant="secondary">Ver orden</Button>
            </Link>
            {canAssign && (
              <Button
                size="sm"
                onClick={() => takeDispute(item)}
                disabled={isBusy(item.id, "assign")}
              >
                {isBusy(item.id, "assign") ? "Asignando..." : "Aceptar disputa"}
              </Button>
            )}
            {canResolve && (
              <>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => resolve(item, "buyer_win")}
                  disabled={isBusy(item.id, "buyer_win")}
                >
                  {isBusy(item.id, "buyer_win") ? "Aplicando..." : "A favor comprador"}
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => resolve(item, "seller_win")}
                  disabled={isBusy(item.id, "seller_win")}
                >
                  {isBusy(item.id, "seller_win") ? "Aplicando..." : "A favor vendedor"}
                </Button>
              </>
            )}
          </div>
        </CardBody>
      </Card>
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

      <Card>
        <CardBody>
          <form onSubmit={submitFilters} className="grid gap-4 md:grid-cols-4">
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
                placeholder="UUID o deja vacío para todas"
                className="mt-1 w-full rounded border border-slate-200 p-2 text-sm focus:border-slate-500 focus:outline-none"
              />
            </div>
            <div className="flex items-end gap-2">
              <Button type="submit" className="flex-1">
                Aplicar filtros
              </Button>
              <Button type="button" variant="secondary" onClick={clearFilters}>
                Limpiar
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {loading ? (
        <Card>
          <CardBody className="text-sm text-slate-500">Cargando disputas...</CardBody>
        </Card>
      ) : error ? (
        <Card>
          <CardBody className="text-sm text-rose-700">{error}</CardBody>
        </Card>
      ) : items.length === 0 ? (
        <Card>
          <CardBody className="text-sm text-slate-500">
            No encontramos disputas con los filtros seleccionados.
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">{items.map(renderCard)}</div>
      )}
    </div>
  );
}
