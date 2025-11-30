const FEE_PCT = 0.05;
const IVA_PCT = 0.19; // IVA aplicado solo sobre la comisión

const coerceInt = (value) => Math.round(Number(value || 0));

/**
 * Calcula montos de la orden con comisión e IVA de la comisión.
 * Retorna valores enteros en CLP con nombres nuevos y alias de compatibilidad.
 */
export function computeOrderAmounts(unitPrice, quantity) {
  const safeQty = Math.max(1, Number(quantity) || 1);
  const price_base = coerceInt(unitPrice) * safeQty;
  const commission_fee = coerceInt(price_base * FEE_PCT);
  const commission_vat = coerceInt(commission_fee * IVA_PCT);
  const buyer_total = price_base + commission_fee + commission_vat;
  const seller_amount = price_base;

  return {
    price_base,
    commission_fee,
    commission_vat,
    buyer_total,
    seller_amount,
    // Alias legacy
    base_amount: price_base,
    commission: commission_fee,
    commission_iva: commission_vat,
    total: buyer_total,
  };
}

export function withFeeBreakdown(order) {
  if (!order) return null;

  const hasPersistedBreakdown =
    order.price_base != null &&
    order.commission_fee != null &&
    order.commission_vat != null &&
    order.buyer_total != null &&
    order.seller_amount != null;

  if (hasPersistedBreakdown) {
    const price_base = coerceInt(order.price_base);
    const commission_fee = coerceInt(order.commission_fee);
    const commission_vat = coerceInt(order.commission_vat);
    const buyer_total = coerceInt(order.buyer_total);
    const seller_amount = coerceInt(order.seller_amount);
    return {
      price_base,
      commission_fee,
      commission_vat,
      buyer_total,
      seller_amount,
      base_amount: price_base,
      commission: commission_fee,
      commission_iva: commission_vat,
      total: buyer_total,
    };
  }

  const computed = computeOrderAmounts(
    order.unit_price_clp ?? order.listing_price_clp ?? 0,
    order.quantity ?? 1
  );
  return {
    ...computed,
    total: order.total_clp ?? computed.total,
    buyer_total: order.total_clp ?? computed.buyer_total,
  };
}

export const feeConstants = {
  FEE_PCT,
  IVA_PCT,
};
