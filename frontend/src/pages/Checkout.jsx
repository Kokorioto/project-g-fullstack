import React, { useMemo, useState } from "react";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { createOrder as createOrderApi, webpayInit } from "../services/api";
import { useNavigate } from "react-router-dom";
import { navigateToWebpay } from "../utils/payments";

const COMMISSION_RATE = 0.05;
const IVA_RATE = 0.19; // aplicado solo a la comisiÃ³n

export default function Checkout() {
  const { cartItems } = useShop();
  const { isAuthenticated } = useAuth();
  const { addToast } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const navigate = useNavigate();

  const { total, fee } = useMemo(() => {
    const base = cartItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
    const commission = Math.round(base * COMMISSION_RATE);
    const commissionIva = Math.round(commission * IVA_RATE);
    return { total: base + commission + commissionIva, fee: { base, commission, commissionIva } };
  }, [cartItems]);

  const formatCurrency = (value) =>
    (Number(value) || 0).toLocaleString("es-CL", {
      style: "currency",
      currency: "CLP",
      minimumFractionDigits: 0,
    });

  const placeOrder = async () => {
    if (!isAuthenticated) {
      addToast("Inicia sesiÃ³n para confirmar compra", "warning");
      return;
    }
    if (cartItems.length === 0) {
      addToast("Tu carrito estÃ¡ vacÃ­o", "info");
      return;
    }
    setIsSubmitting(true);
    try {
      // Flujo mÃ­nimo: tomar solo el primer item y procesar usando listingId
      const item = cartItems[0];
      const listingId = item.listingId || item.listing_id;
      if (!listingId) throw new Error("El producto no tiene listingId");
      const { data: order } = await createOrderApi(listingId);
      const { data: init } = await webpayInit(order.id, { "Idempotency-Key": `ck-${Date.now()}` });
      navigateToWebpay(navigate, { orderId: order.id, token: init.token, url: init.url });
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
        <p className="text-slate-600">Tu carrito estÃ¡ vacÃ­o.</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <div className="lg:col-span-2 space-y-3">
            {cartItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 border rounded-lg p-3 bg-white">
                <img
                  src={item.imageUrl || "https://source.unsplash.com/featured/100x100?gaming"}
                  alt={item.name}
                  className="w-16 h-16 object-cover rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-800 line-clamp-1">{item.name}</p>
                  <p className="text-sm text-slate-500 line-clamp-2">{item.description}</p>
                </div>
                <p className="text-sm font-semibold text-slate-900">{formatCurrency(item.price || 0)}</p>
              </div>
            ))}
          </div>
          <aside className="bg-white border rounded-lg p-4 h-max space-y-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-slate-600">Total</span>
              <span className="text-lg font-bold">{formatCurrency(total)}</span>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 space-y-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                  Transparencia
                </span>
                <span className="text-xs text-slate-500">ComisiÃ³n 5% + IVA 19% aplicado sobre la comisiÃ³n.</span>
              </div>
              <div className="flex justify-between">
                <span>Precio catÃ¡logo</span>
                <span className="font-semibold">{formatCurrency(fee.base)}</span>
              </div>
              <div className="flex justify-between">
                <span>ComisiÃ³n (5%)</span>
                <span>{formatCurrency(fee.commission)}</span>
              </div>
              <div className="flex justify-between">
                <span>IVA 19% comisiÃ³n</span>
                <span>{formatCurrency(fee.commissionIva)}</span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 font-semibold text-slate-900">
                <span>Total con cargos</span>
                <span>{formatCurrency(total)}</span>
              </div>
            </div>
            <button
              className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-50"
              disabled={isSubmitting}
              onClick={placeOrder}
            >
              {isSubmitting ? "Confirmando..." : "Confirmar pedido"}
            </button>
            {!isAuthenticated && (
              <p className="text-xs text-slate-500 mt-2">Debes iniciar sesiÃ³n para completar tu compra.</p>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

