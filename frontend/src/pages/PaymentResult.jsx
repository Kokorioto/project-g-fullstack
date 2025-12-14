import React, { useEffect, useMemo, useRef } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { getWallet } from "../services/api";

const STATUS_COPY = {
  success: {
    title: "Pago autorizado",
    description: "Recibimos la confirmación de Webpay. Tu orden seguirá su flujo normal dentro del marketplace.",
    badge: "Completado",
    badgeClass: "bg-emerald-100 text-emerald-700",
  },
  failed: {
    title: "Pago rechazado",
    description: "El pago no pudo completarse. Puedes intentarlo nuevamente o elegir otro método.",
    badge: "Rechazado",
    badgeClass: "bg-rose-100 text-rose-700",
  },
  aborted: {
    title: "Pago cancelado",
    description: "Cancelaste el flujo en Webpay antes de finalizar. La orden volvió a estado inicial.",
    badge: "Cancelado",
    badgeClass: "bg-amber-100 text-amber-700",
  },
  error: {
    title: "Ocurrió un error",
    description: "No pudimos obtener el resultado desde Webpay. Revisa tu historial o intenta nuevamente en unos minutos.",
    badge: "Error",
    badgeClass: "bg-slate-200 text-slate-700",
  },
};

export default function PaymentResult() {
  const [search] = useSearchParams();
  const formRef = useRef(null);
  const { refreshCurrentUser } = useAuth();

  const rawStatus = search.get("status");
  const statusKey = rawStatus || null;
  const orderId = search.get("order") || search.get("order_id");
  const topupId = search.get("topup");
  const plan = search.get("plan");
  const flow = search.get("flow") || (plan ? "plan" : topupId ? "wallet" : "order");
  const isTopup = flow === "wallet";
  const isPlan = flow === "plan";
  const amount = search.get("amount");
  const code = search.get("code") ?? search.get("message");
  const token = search.get("token");
  const encodedUrl = search.get("url");
  const redirectUrl = encodedUrl ? decodeURIComponent(encodedUrl) : null;

  useEffect(() => {
    if (statusKey !== "success") return;
    if (isTopup || isPlan) {
      refreshCurrentUser?.();
    }
    if (isTopup) {
      getWallet()
        .then(({ data }) => {
          if (typeof window !== "undefined" && data?.balance_clp != null) {
            window.localStorage.setItem("project-g-wallet-balance", String(Number(data.balance_clp)));
          }
        })
        .catch(() => {});
    }
  }, [isTopup, isPlan, statusKey, refreshCurrentUser]);

  useEffect(() => {
    if (token && redirectUrl && formRef.current) {
      formRef.current.submit();
    }
  }, [token, redirectUrl]);

  const viewConfig = useMemo(() => {
    if (isPlan) {
      if (statusKey === "success") {
        return {
          title: "Gracias por suscribirte",
          description: "Puedes ver tus suscripciones y beneficios del Plan Pro.",
          badge: "Completado",
          badgeClass: "bg-emerald-100 text-emerald-700",
        };
      }
      if (statusKey === "failed") {
        return {
          title: "Suscripción rechazada",
          description: "Webpay rechazó el pago de la suscripción. No se hicieron cargos.",
          badge: "Rechazado",
          badgeClass: "bg-rose-100 text-rose-700",
        };
      }
      if (statusKey === "aborted") {
        return {
          title: "Suscripción cancelada",
          description: "Cancelaste el flujo antes de pagar. No se realizaron cargos.",
          badge: "Cancelado",
          badgeClass: "bg-amber-100 text-amber-700",
        };
      }
    }

    const base = STATUS_COPY[statusKey] || STATUS_COPY.error;
    if (!isTopup) return base;
    if (statusKey === "success") {
      return {
        ...base,
        title: "Recarga acreditada",
        description: "El pago fue aprobado y el saldo quedó disponible en tu wallet para pujar o comprar.",
      };
    }
    if (statusKey === "failed") {
      return {
        ...base,
        title: "Recarga rechazada",
        description: "Webpay rechazó la recarga. No se hicieron cargos, intenta nuevamente.",
      };
    }
    if (statusKey === "aborted") {
      return {
        ...base,
        title: "Recarga cancelada",
        description: "Cancelaste el flujo antes de pagar. No se realizaron cargos.",
      };
    }
    return base;
  }, [statusKey, isTopup, isPlan]);

  if (token && redirectUrl) {
    return (
      <div className="max-w-xl mx-auto py-14 px-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
          <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            Redirigiendo a Webpay
          </span>
          <h1 className="text-2xl font-semibold text-slate-900">Conectando con Webpay...</h1>
          <p className="text-sm text-slate-600">
            Estamos enviando tus datos de pago de forma segura. Si no eres redirigido automáticamente, utiliza el botón para continuar.
          </p>
          <form method="POST" ref={formRef} action={redirectUrl}>
            <input type="hidden" name="token_ws" value={token} />
            <button
              type="submit"
              className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              Continuar con Webpay
            </button>
          </form>
        </div>
      </div>
    );
  }

  if (!statusKey) {
    return (
      <div className="max-w-xl mx-auto py-14 px-4">
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6 space-y-4">
          <h1 className="text-2xl font-semibold text-slate-900">No hay información de pago</h1>
          <p className="text-sm text-slate-600">
            No pudimos encontrar un resultado asociado a esta URL. Revisa el detalle de tu orden y vuelve a pulsar “Pagar”.
          </p>
          <div className="flex gap-3">
            <Link
              to={isTopup ? "/recargar" : "/compras"}
              className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700"
            >
              {isTopup ? "Ir a mi wallet" : "Ir a mis compras"}
            </Link>
            <Link
              to="/"
              className="inline-flex items-center rounded-lg border border-slate-200 px-4 py-2 text-sm font-semibold hover:border-slate-300"
            >
              Volver al catálogo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto py-14 px-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <span className={`text-xs font-semibold px-3 py-1 rounded-full ${viewConfig.badgeClass}`}>
            {viewConfig.badge}
          </span>
          {orderId && <span className="text-xs font-mono text-slate-500">Orden #{orderId}</span>}
          {isTopup && topupId && <span className="text-xs font-mono text-slate-500">Recarga #{topupId}</span>}
          {isPlan && plan && <span className="text-xs font-mono text-slate-500">Plan {plan}</span>}
        </div>
        <h1 className="text-2xl font-semibold text-slate-900 mb-2">{viewConfig.title}</h1>
        <p className="text-slate-600 mb-6">{viewConfig.description}</p>
        <dl className="space-y-2 text-sm text-slate-600">
          {amount && (
            <div className="flex items-center justify-between">
              <dt className="font-medium text-slate-500">Monto</dt>
              <dd className="font-semibold text-slate-900">
                {Number(amount).toLocaleString("es-CL", {
                  style: "currency",
                  currency: "CLP",
                  minimumFractionDigits: 0,
                })}
              </dd>
            </div>
          )}
          {code && (
            <div className="flex items-center justify-between">
              <dt className="font-medium text-slate-500">Detalle</dt>
              <dd className="font-semibold text-slate-900">{code}</dd>
            </div>
          )}
        </dl>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to={isPlan ? "/planes" : isTopup ? "/recargar" : "/compras"}
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            {isPlan ? "Ir a planes" : isTopup ? "Ver mi wallet" : "Ver mis compras"}
          </Link>
          {!isPlan && (
            <Link
              to="/"
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold hover:border-slate-300"
            >
              Volver al catálogo
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
