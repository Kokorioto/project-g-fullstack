export const COMMISSION_RATE = 0.05;
export const VAT_RATE = 0.19;
export const PAYMENT_GATEWAY_RATE = 0.03;

const toInt = (value) => Math.round(Number(value || 0));

export function calculateOrderPricing(basePriceInput, quantity = 1) {
  const qty = Math.max(1, Number(quantity) || 1);
  const basePrice = toInt(basePriceInput) * qty;

  const buyerFee = toInt(basePrice * COMMISSION_RATE);
  const buyerFeeVat = toInt(buyerFee * VAT_RATE);

  const sellerFee = toInt(basePrice * COMMISSION_RATE);
  const sellerFeeVat = toInt(sellerFee * VAT_RATE);

  const buyerSubtotal = basePrice + buyerFee + buyerFeeVat;
  const paymentGatewayFee = toInt(buyerSubtotal * PAYMENT_GATEWAY_RATE);

  const buyerTotal = buyerSubtotal + paymentGatewayFee;
  const sellerNetAmount = Math.max(0, basePrice - sellerFee - sellerFeeVat);

  return {
    basePrice,
    buyerFee,
    buyerFeeVat,
    sellerFee,
    sellerFeeVat,
    paymentGatewayFee,
    buyerTotal,
    sellerNetAmount,
  };
}

export default {
  calculateOrderPricing,
  COMMISSION_RATE,
  VAT_RATE,
  PAYMENT_GATEWAY_RATE,
};
