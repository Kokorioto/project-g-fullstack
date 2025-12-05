import { COMMISSION_RATE, VAT_RATE, PAYMENT_GATEWAY_RATE } from "../config/fees.js";

const toInt = (value) => Math.round(Number(value || 0));

export function calculateOrderPricing(basePriceInput, quantity = 1) {
  const safeQty = Math.max(1, Number(quantity) || 1);
  const price_base = toInt(basePriceInput) * safeQty;

  const buyer_fee = toInt(price_base * COMMISSION_RATE);
  const buyer_fee_vat = toInt(buyer_fee * VAT_RATE);

  const seller_fee = toInt(price_base * COMMISSION_RATE);
  const seller_fee_vat = toInt(seller_fee * VAT_RATE);

  const buyer_subtotal = price_base + buyer_fee + buyer_fee_vat;
  const payment_gateway_fee = toInt(buyer_subtotal * PAYMENT_GATEWAY_RATE);

  const buyer_total = buyer_subtotal + payment_gateway_fee;
  const seller_net_amount = Math.max(0, price_base - seller_fee - seller_fee_vat);

  return {
    // valores principales
    price_base,
    buyer_fee,
    buyer_fee_vat,
    seller_fee,
    seller_fee_vat,
    payment_gateway_fee,
    buyer_total,
    seller_net_amount,
    // alias camelCase
    basePrice: price_base,
    buyerFee: buyer_fee,
    buyerFeeVat: buyer_fee_vat,
    sellerFee: seller_fee,
    sellerFeeVat: seller_fee_vat,
    paymentGatewayFee: payment_gateway_fee,
    buyerTotal: buyer_total,
    sellerNetAmount: seller_net_amount,
    // alias legacy
    base_amount: price_base,
    commission_fee: buyer_fee,
    commission_vat: buyer_fee_vat,
    commission: buyer_fee,
    commission_iva: buyer_fee_vat,
    seller_amount: seller_net_amount,
    total: buyer_total,
  };
}

export function computeOrderAmounts(unitPrice, quantity) {
  return calculateOrderPricing(unitPrice, quantity);
}

export function withFeeBreakdown(order) {
  if (!order) return null;

  const coerceInt = (value) => (value == null ? null : toInt(value));

  const price_base = coerceInt(order.price_base ?? order.base_price ?? order.basePrice);
  const buyer_fee = coerceInt(order.buyer_fee ?? order.commission_fee ?? order.buyerFee);
  const buyer_fee_vat = coerceInt(order.buyer_fee_vat ?? order.commission_vat ?? order.buyerFeeVat);
  const seller_fee = coerceInt(order.seller_fee ?? order.sellerFee);
  const seller_fee_vat = coerceInt(order.seller_fee_vat ?? order.sellerFeeVat);
  const payment_gateway_fee = coerceInt(order.payment_gateway_fee ?? order.paymentGatewayFee);
  const buyer_total = coerceInt(order.buyer_total ?? order.total ?? order.total_clp ?? order.buyerTotal);
  const seller_net_amount = coerceInt(
    order.seller_net_amount ?? order.seller_amount ?? order.sellerNetAmount ?? order.seller_amount_clp
  );

  const hasPersisted =
    price_base != null &&
    buyer_fee != null &&
    buyer_fee_vat != null &&
    seller_fee != null &&
    seller_fee_vat != null &&
    payment_gateway_fee != null &&
    buyer_total != null &&
    seller_net_amount != null;

  if (hasPersisted) {
    return {
      price_base,
      basePrice: price_base,
      buyer_fee,
      buyerFee: buyer_fee,
      buyer_fee_vat,
      buyerFeeVat: buyer_fee_vat,
      seller_fee,
      sellerFee: seller_fee,
      seller_fee_vat,
      sellerFeeVat: seller_fee_vat,
      payment_gateway_fee,
      paymentGatewayFee: payment_gateway_fee,
      buyer_total,
      buyerTotal: buyer_total,
      seller_net_amount,
      sellerNetAmount: seller_net_amount,
      base_amount: price_base,
      commission_fee: buyer_fee,
      commission_vat: buyer_fee_vat,
      commission: buyer_fee,
      commission_iva: buyer_fee_vat,
      seller_amount: seller_net_amount,
      total: buyer_total,
    };
  }

  const computed = calculateOrderPricing(
    order.price_base ?? order.unit_price_clp ?? order.listing_price_clp ?? order.base_amount ?? 0,
    order.quantity ?? 1
  );
  const fallbackBuyerTotal = coerceInt(order.total_clp ?? computed.buyer_total ?? computed.total);
  return {
    ...computed,
    buyer_total: fallbackBuyerTotal,
    buyerTotal: fallbackBuyerTotal,
    total: fallbackBuyerTotal,
  };
}

export const feeConstants = {
  COMMISSION_RATE,
  VAT_RATE,
  PAYMENT_GATEWAY_RATE,
};
