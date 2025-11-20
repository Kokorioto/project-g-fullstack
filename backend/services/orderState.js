// orderState.js - Reglas de transición de estados de orden (escrow)
export const VALID = {
  CREATED:                ['PAYMENT_PENDING', 'CANCELLED'],
  PAYMENT_PENDING:        ['PAID_HELD', 'FAILED', 'CANCELLED'],
  PAID_HELD:              ['DELIVERY_IN_PROGRESS', 'DELIVERED_BY_SELLER', 'DISPUTED', 'REFUNDED'],
  DELIVERY_IN_PROGRESS:   ['DELIVERED_BY_SELLER', 'DISPUTED'],
  DELIVERED_BY_SELLER:    ['CONFIRMED_BY_BUYER', 'DISPUTED'],
  CONFIRMED_BY_BUYER:     ['RELEASED'],
  DISPUTED:               ['REFUNDED', 'RELEASED'],
  REFUNDED:               [],
  RELEASED:               [],
  CANCELLED:              [],
  FAILED:                 []
};

export function canTransition(from, to) {
  return (VALID[from] || []).includes(to);
}

export default { canTransition, VALID };

