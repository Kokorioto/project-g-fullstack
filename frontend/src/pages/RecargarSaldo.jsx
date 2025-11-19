import React, { useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { createWebpayTransaction } from "../services/api";
import { redirectToWebpay } from "../utils/webpay";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const PRESETS = [5000, 10000, 20000, 50000];

export default function RecargarSaldo() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [orderId, setOrderId] = useState("");
  const [amount, setAmount] = useState("");
  const [processing, setProcessing] = useState(false);

  const resolvedAmount = useMemo(() => {
    if (!amount) return "";
    const numeric = Math.max(1000, Number(amount) || 0);
    return currencyFormatter.format(numeric);
  }, [amount]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!orderId.trim()) {
      addToast("Ingresa la orden ligada a tu recarga", "warning");
      return;
    }
    setProcessing(true);
    try {
      const buyOrder = `WALLET-${orderId}-${Date.now()}`;
      const sessionId = `${user?.id || "wallet"}-${Date.now()}`;
      const idempotency = `wallet-${orderId}-${Date.now()}`;
      const payload = {
        order_id: orderId.trim(),
        buyOrder,
        sessionId,
      };
      if (amount) {
        payload.amount = Math.max(1000, Math.round(Number(amount) || 0));
      }
      const { data } = await createWebpayTransaction(payload, {
        "Idempotency-Key": idempotency,
      });
      redirectToWebpay(data.url, data.token);
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "No pudimos iniciar la transacción";
      addToast(message, "error");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
      <header className="space-y-2 text-center">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-[0.2em]">Wallet Webpay</p>
        <h1 className="text-3xl font-semibold text-slate-900">Recargar saldo vía Webpay</h1>
        <p className="text-sm text-slate-500">
          Este flujo reutiliza la integración oficial de Webpay Plus. Debes contar con una orden preparada para recarga o
          usar el ID de una orden pendiente antes de iniciar el pago.
        </p>
      </header>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Orden a recargar</label>
            <input
              type="text"
              value={orderId}
              onChange={(e) => setOrderId(e.target.value)}
              placeholder="Ingresa el ID de la orden asociada"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              required
            />
            <p className="text-xs text-slate-500 mt-1">Puedes obtenerla desde “Mis compras” o la sección de órdenes.</p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Monto CLP (opcional)</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
              {PRESETS.map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setAmount(String(value))}
                  className={[
                    "rounded-lg border px-3 py-2 text-sm font-semibold transition-colors",
                    Number(amount) === value
                      ? "border-indigo-400 bg-indigo-50 text-indigo-700"
                      : "border-slate-200 hover:border-indigo-200 text-slate-600",
                  ].join(" ")}
                >
                  {currencyFormatter.format(value)}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={1000}
              step={1000}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej: 15000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            {amount && <p className="text-xs text-slate-500 mt-1">Enviarás {resolvedAmount} al sandbox de Webpay.</p>}
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 text-xs text-slate-500">
            <p>
              Recuerda que este flujo utiliza el sandbox gratuito configurado en el backend. Tras completar Webpay serás
              redirigido a la página de resultado.
            </p>
            <p>
              Usuario: <span className="font-medium">{user?.email || "sin sesión"}</span>
            </p>
          </div>

          <button
            type="submit"
            disabled={processing}
            className="w-full rounded-xl bg-indigo-600 text-white py-3 font-semibold hover:bg-indigo-500 disabled:opacity-60"
          >
            {processing ? "Conectando con Webpay..." : "Ir a Webpay"}
          </button>
        </form>
      </section>
    </div>
  );
}
