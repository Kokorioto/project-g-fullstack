import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

const STATUS_COPY = {
  success: {
    title: 'Pago autorizado',
    description: 'Recibimos la confirmación de Webpay. Tu orden seguirá su flujo normal dentro del marketplace.',
    badge: 'Completado',
    badgeClass: 'bg-emerald-100 text-emerald-700',
  },
  failed: {
    title: 'Pago rechazado',
    description: 'El pago no pudo completarse. Puedes intentarlo nuevamente o elegir otro método.',
    badge: 'Rechazado',
    badgeClass: 'bg-rose-100 text-rose-700',
  },
  aborted: {
    title: 'Pago cancelado',
    description: 'Cancelaste el flujo en Webpay antes de finalizar. La orden volvió a estado inicial.',
    badge: 'Cancelado',
    badgeClass: 'bg-amber-100 text-amber-700',
  },
  error: {
    title: 'Ocurrió un error',
    description: 'No pudimos obtener el resultado desde Webpay. Revisa tu historial o intenta nuevamente en unos minutos.',
    badge: 'Error',
    badgeClass: 'bg-slate-200 text-slate-700',
  },
};

export default function PaymentResult() {
  const [search] = useSearchParams();
  const statusKey = search.get('status') || 'error';
  const orderId = search.get('order');
  const amount = search.get('amount');
  const code = search.get('code') ?? search.get('message');
  const viewConfig = useMemo(
    () => STATUS_COPY[statusKey] || STATUS_COPY.error,
    [statusKey]
  );

  return (
    <div className="max-w-2xl mx-auto py-14 px-4">
      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <div className="flex items-center justify-between mb-4">
          <span className={`text-xs font-semibold px-3 py-1 rounded-full ${viewConfig.badgeClass}`}>
            {viewConfig.badge}
          </span>
          {orderId && (
            <span className="text-xs font-mono text-slate-500">
              Orden #{orderId}
            </span>
          )}
        </div>
        <h1 className="text-2xl font-semibold text-slate-900 mb-2">{viewConfig.title}</h1>
        <p className="text-slate-600 mb-6">{viewConfig.description}</p>
        <dl className="space-y-2 text-sm text-slate-600">
          {amount && (
            <div className="flex items-center justify-between">
              <dt className="font-medium text-slate-500">Monto</dt>
              <dd className="font-semibold text-slate-900">
                {Number(amount).toLocaleString('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 })}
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
            to="/compras"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700"
          >
            Ver mis compras
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold hover:border-slate-300"
          >
            Volver al catálogo
          </Link>
        </div>
      </div>
    </div>
  );
}
