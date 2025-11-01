import React, { useMemo, useState } from "react";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import axios from "axios";

export default function Checkout() {
  const { cartItems, clearCart } = useShop();
  const { isAuthenticated, token } = useAuth();
  const { addToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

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
      const headers = { Authorization: `Bearer ${token}` };
      const base = import.meta.env.VITE_API_URL || "http://localhost:3001/api";
      const created = [];
      for (const item of cartItems) {
        const { data } = await axios.post(`${base}/orders`, { productId: item.id, quantity: 1 }, { headers });
        created.push(data);
      }
      // Simula pasarela de pago: aprobar inmediatamente
      for (const order of created) {
        await axios.post(`${base}/orders/${order.id}/pay`, {}, { headers });
      }
      clearCart();
      addToast("Pago aprobado (demo) y órdenes confirmadas", "success");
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

