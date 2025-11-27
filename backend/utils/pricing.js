const COMMISSION_RATE = 0.05;
const IVA_RATE = 0.19; // IVA aplicado solo sobre la comisión

/**
 * Calcula montos de la orden con comisión y el IVA de la comisión.
 * Retorna valores enteros en CLP.
 */
export function computeOrderAmounts(unitPrice, quantity) {
  const safeQty = Math.max(1, Number(quantity) || 1);
  const base = Math.round(Number(unitPrice || 0) * safeQty);
  const commission = Math.round(base * COMMISSION_RATE);
  const commissionIva = Math.round(commission * IVA_RATE);
  const total = base + commission + commissionIva;
  return { base_amount: base, commission, commission_iva: commissionIva, total };
}

export function withFeeBreakdown(order) {
  if (!order) return null;
  const { base_amount, commission, commission_iva, total } = computeOrderAmounts(
    order.unit_price_clp ?? order.listing_price_clp ?? 0,
    order.quantity ?? 1
  );
  return {
    base_amount,
    commission,
    commission_iva,
    total: order.total_clp ?? total,
  };
}

export const feeConstants = {
  COMMISSION_RATE,
  IVA_RATE,
};

