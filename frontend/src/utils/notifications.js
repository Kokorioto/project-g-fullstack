const disputeStatusSuffix = (payload) =>
  payload?.dispute_status ? ` (estado: ${payload.dispute_status})` : '';

export function formatNotificationMessage(notification) {
  if (!notification) return '';
  const type = notification.type;
  const payload = notification.payload || {};
  const orderId = payload.order_id;
  const disputeId = payload.dispute_id;
  switch (type) {
    case 'ORDER_CREATE':
      return orderId ? `Nueva orden #${orderId}` : 'Nueva orden de venta';
    case 'ORDER_DELIVER':
      return 'El vendedor marcó la entrega';
    case 'ORDER_CONFIRM':
      return 'El comprador confirmó la recepción';
    case 'ORDER_MESSAGE':
      return 'Nuevo mensaje en el chat de la orden';
    case 'PAYMENT_COMMIT':
      return 'Pago confirmado correctamente';
    case 'DISPUTE_OPEN':
      return disputeId
        ? `Se abrió la disputa #${disputeId}${disputeStatusSuffix(payload)}`
        : `Se abrió una disputa${disputeStatusSuffix(payload)}`;
    case 'DISPUTE_MODERATOR_ASSIGNED':
      return `Un moderador se ha unido a la disputa${disputeStatusSuffix(payload)}`;
    case 'DISPUTE_RESOLVED': {
      const decision = payload.decision;
      if (decision === 'buyer_win') {
        return `Disputa resuelta a favor del comprador${disputeStatusSuffix(payload)}`;
      }
      if (decision === 'seller_win') {
        return `Disputa resuelta a favor del vendedor${disputeStatusSuffix(payload)}`;
      }
      return `Disputa resuelta${disputeStatusSuffix(payload)}`;
    }
    case 'ORDER_RELEASED':
      return 'Un moderador liberó el pago al vendedor';
    case 'PAYOUT_PAID':
      return 'Tu retiro fue marcado como pagado';
    case 'LISTING_QUESTION':
      return 'Nueva consulta sobre una publicación';
    default:
      return type || 'Notificación';
  }
}

export function getNotificationLink(notification, user) {
  if (!notification) return null;
  const payload = notification.payload || {};
  const orderId = payload.order_id;
  const disputeId = payload.dispute_id;
  const isAdmin =
    user?.role === 'admin' || user?.role === 'moderator' || user?.isSuperadmin;

  const orderLink = orderId ? `/orden/${orderId}` : null;

  switch (notification.type) {
    case 'ORDER_CREATE':
    case 'ORDER_DELIVER':
    case 'ORDER_CONFIRM':
    case 'ORDER_MESSAGE':
    case 'PAYMENT_COMMIT':
      return orderLink;
    case 'DISPUTE_OPEN':
    case 'DISPUTE_MODERATOR_ASSIGNED':
    case 'DISPUTE_RESOLVED':
      if (isAdmin && disputeId) {
        return `/admin/disputas?dispute_id=${disputeId}`;
      }
      return orderLink;
    case 'ORDER_RELEASED':
      return orderLink;
    case 'PAYOUT_PAID':
      return '/finanzas';
    case 'LISTING_QUESTION':
      return payload.listing_id ? `/productos/${payload.listing_id}` : '/compras';
    default:
      return orderLink;
  }
}
