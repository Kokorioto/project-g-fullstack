import React, { useMemo } from "react";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

export default function PriceBreakdownPreview({ priceBase = 0, className = "" }) {
  const breakdown = useMemo(() => {
    const base = Math.max(0, Number(priceBase) || 0);
    const commission = Math.round(base * 0.05);
    const commissionVat = Math.round(commission * 0.19);
    const estimatedTotal = base + commission + commissionVat;
    return { base, commission, commissionVat, estimatedTotal };
  }, [priceBase]);

  return (
    <div
      className={`space-y-1 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 ${className}`}
    >
      <div className="flex justify-between">
        <span>Comisión 5%</span>
        <span>{currencyFormatter.format(breakdown.commission)}</span>
      </div>
      <div className="flex justify-between">
        <span>IVA 19% (sobre comisión)</span>
        <span>{currencyFormatter.format(breakdown.commissionVat)}</span>
      </div>
      <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900">
        <span>Total estimado</span>
        <span>{currencyFormatter.format(breakdown.estimatedTotal)}</span>
      </div>
    </div>
  );
}
