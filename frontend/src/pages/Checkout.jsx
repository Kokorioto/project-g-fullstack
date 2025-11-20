import React, { useMemo, useState } from "react";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
<<<<<<< HEAD
import { createOrder as createOrderApi, createWebpayTransaction } from "../services/api";
import { redirectToWebpay } from "../utils/webpay";
=======
import { createOrder as createOrderApi, webpayInit } from "../services/api";
import { useNavigate } from "react-router-dom";
import { navigateToWebpay } from "../utils/payments";
>>>>>>> Damian

export default function Checkout() {
  const { cartItems } = useShop();
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const resolveAmount = (order) => {
    if (!order) return 0;
    if (order.total_clp != null) return Math.round(Number(order.total_clp));
    if (order.amount_clp != null) return Math.round(Number(order.amount_clp));
    const unit = Number(order.unit_price_clp || order.price_clp || 0);
    const qty = Number(order.quantity || 1);
    return Math.round(unit * qty);
  };

  const total = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.price || 0), 0),
    [cartItems]
  );

  const placeOrder = async () => {
    if (!isAuthenticated) {
      addToast("Inicia sesión para confirmar compra", "warning");
      return;
    }
    if (cartItems.length === 0) {
      addToast("Tu carrito está vacío", "info");
      return;
    }
    setIsSubmitting(true);
    try {
      // Flujo mínimo: tomar solo el primer item y procesar usando listingId
      const item = cartItems[0];
      const listingId = item.listingId || item.listing_id;
      if (!listingId) throw new Error('El producto no tiene listingId');
      const { data: order } = await createOrderApi(listingId);
<<<<<<< HEAD
      const amount = resolveAmount(order);
      const buyOrder = `PG-${order.id}-${Date.now()}`;
      const sessionId = `${order.id}-${Date.now()}`;
      const headers = { 'Idempotency-Key': `ck-${Date.now()}` };
      const { data: tx } = await createWebpayTransaction(
        { order_id: order.id, amount, buyOrder, sessionId },
        headers
      );
      redirectToWebpay(tx.url, tx.token);
=======
      const { data: init } = await webpayInit(order.id, { 'Idempotency-Key': `ck-${Date.now()}` });
      navigateToWebpay(navigate, { orderId: order.id, token: init.token, url: init.url });
>>>>>>> Damian
    } catch (e) {
      addToast("No pudimos crear la orden", "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container mx-auto px-4 py-8">
      <h1 className="text-2xl font-semibold text-slate-900 mb-4">Checkout</h1>
      {cartItems.length === 0 ? (
        <p className="text-slate-600">Tu carrito está vacío.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-3">
            {cartItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 border rounded-lg p-3 bg-white">
                <img src={item.imageUrl || "https://source.unsplash.com/featured/100x100?gaming"} alt={item.name} className="w-16 h-16 object-cover rounded" />
                <div className="flex-1">
                  <p className="font-medium text-slate-800 line-clamp-1">{item.name}</p>
                  <p className="text-sm text-slate-500 line-clamp-2">{item.description}</p>
                </div>
                <p className="text-sm font-semibold text-slate-900">{Number(item.price || 0).toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</p>
              </div>
            ))}
          </div>
          <aside className="bg-white border rounded-lg p-4 h-max">
            <div className="flex items-center justify-between mb-2">
              <span className="text-slate-600">Total</span>
              <span className="text-lg font-bold">{total.toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</span>
            </div>
            <button
              className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              disabled={isSubmitting}
              onClick={placeOrder}
            >
              {isSubmitting ? "Confirmando…" : "Confirmar pedido"}
            </button>
            {!isAuthenticated && (
              <p className="text-xs text-slate-500 mt-2">Debes iniciar sesión para completar tu compra.</p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}
