import React, { useEffect, useState } from "react";
import { adminPlatformSummary } from "../../services/api";

const formatCurrency = (value) =>
  (Number(value) || 0).toLocaleString("es-CL", {
    style: "currency",
    currency: "CLP",
    minimumFractionDigits: 0,
  });

export default function PlatformFinancePanel() {
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    (async () => {
      setIsLoading(true);
      setError("");
      try {
        const { data } = await adminPlatformSummary();
        if (!active) return;
        setSummary(data || null);
      } catch (err) {
        console.error("Error cargando finanzas plataforma", err);
        if (active) setError(err?.response?.data?.message || "No se pudo obtener el resumen");
      } finally {
        if (active) setIsLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="bg-white border border-slate-200 rounded-2xl shadow-sm">
      <div className="px-6 py-4 border-b border-slate-100">
        <h2 className="text-xl font-semibold text-slate-900">Finanzas de la plataforma</h2>
        <p className="text-sm text-slate-500">Resumen agregado de la billetera interna de Project G.</p>
      </div>
      <div className="px-6 py-4">
        {isLoading && <p className="text-sm text-slate-500">Cargando resumen...</p>}
        {error && <p className="text-sm text-rose-600">{error}</p>}
        {!isLoading && !error && summary && (
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
              <dt className="text-xs uppercase font-semibold text-slate-500">Balance actual</dt>
              <dd className="text-xl font-semibold text-slate-900">
                {formatCurrency(summary.current_balance_clp ?? summary.balance_clp)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
              <dt className="text-xs uppercase font-semibold text-slate-500">Total cobrado a compradores</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatCurrency(summary.totals?.order_charges ?? summary.totals?.total_charged_to_buyers ?? summary.total_order_charges)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
              <dt className="text-xs uppercase font-semibold text-slate-500">Total pagado a vendedores</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatCurrency(summary.totals?.payouts_to_sellers ?? summary.totals?.total_paid_to_sellers ?? summary.total_payouts_to_sellers)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
              <dt className="text-xs uppercase font-semibold text-slate-500">Total reembolsado a compradores</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatCurrency(summary.totals?.refunds_to_buyers ?? summary.totals?.total_refunded_to_buyers ?? summary.total_refunds_to_buyers)}
              </dd>
            </div>
            <div className="rounded-lg border border-slate-100 bg-slate-50/60 p-4">
              <dt className="text-xs uppercase font-semibold text-slate-500">Ganancia neta (comisión + IVA)</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {formatCurrency(summary.totals?.platform_fee ?? summary.total_platform_fee)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}
