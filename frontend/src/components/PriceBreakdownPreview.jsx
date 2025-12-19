import React, { useMemo } from "react";
import {
  calculateOrderPricing,
  COMMISSION_RATE,
  VAT_RATE,
  PAYMENT_GATEWAY_RATE,
} from "../utils/pricing";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

export default function PriceBreakdownPreview({ priceBase = 0, className = "", compact = false }) {
  const breakdown = useMemo(() => calculateOrderPricing(priceBase, 1), [priceBase]);

  return (
    <div
      className={`rounded-lg border border-slate-100 bg-slate-50 text-[11px] text-slate-600 ${
        compact ? "space-y-0.5 px-3 py-2" : "space-y-1 px-3 py-2"
      } ${className}`}
    >
      <div className="flex justify-between">
        <span>Precio base</span>
        <span>{currencyFormatter.format(breakdown.basePrice)}</span>
      </div>
      <div className="flex justify-between">
        <span>Comisión comprador ({Math.round(COMMISSION_RATE * 100)}%)</span>
        <span>{currencyFormatter.format(breakdown.buyerFee)}</span>
      </div>
      <div className="flex justify-between">
        <span>IVA {Math.round(VAT_RATE * 100)}% (solo sobre comisión)</span>
        <span>{currencyFormatter.format(breakdown.buyerFeeVat)}</span>
      </div>
      <div className="flex justify-between">
        <span>Cargo Webpay {Math.round(PAYMENT_GATEWAY_RATE * 100)}%</span>
        <span>{currencyFormatter.format(breakdown.paymentGatewayFee)}</span>
      </div>
      <div className="flex justify-between border-t border-slate-200 pt-1 font-semibold text-slate-900">
        <span>Total comprador</span>
        <span>{currencyFormatter.format(breakdown.buyerTotal)}</span>
      </div>
    </div>
  );
}
