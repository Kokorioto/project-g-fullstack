import React, { useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { walletTopupInit } from "../services/api";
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
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [processing, setProcessing] = useState(false);

  const resolvedAmount = useMemo(() => {
    if (!amount) return "";
    const numeric = Math.max(1000, Number(amount) || 0);
    return currencyFormatter.format(numeric);
  }, [amount]);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const numericAmount = Math.max(1000, Number(amount) || 0);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      addToast("Ingresa un monto vÃ¡lido (mÃ­nimo $1.000 CLP)", "warning");
      return;
    }
    setProcessing(true);
    try {
      const idempotency = `wallet-topup-${numericAmount}-${Date.now()}`;
      const payload = { amount_clp: numericAmount, note: note?.trim() || undefined };
      const { data } = await walletTopupInit(payload, { "Idempotency-Key": idempotency });
      redirectToWebpay(data.url, data.token);
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.message ||
        "No pudimos iniciar la transacciÃ³n";
      addToast(message, "error");
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-12 space-y-8">
      <header className="space-y-2 text-center">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-[0.2em]">Wallet Webpay</p>
        <h1 className="text-3xl font-semibold text-slate-900">Recargar saldo vÃ­a Webpay</h1>
        <p className="text-sm text-slate-500">
          Usa los montos rÃ¡pidos o ingresa un valor personalizado. Te enviaremos al flujo oficial de Webpay Plus y, al finalizar,
          abonaremos tu saldo en la wallet para que puedas pujar o comprar de inmediato.
        </p>
      </header>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <form className="space-y-5" onSubmit={handleSubmit}>
          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Monto CLP</label>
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
              step={500}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Ej: 15000"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              autoComplete="off"
            />
            {amount && <p className="text-xs text-slate-500 mt-1">EnviarÃ¡s {resolvedAmount} al sandbox de Webpay.</p>}
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">Referencia (opcional)</label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej: Recarga para pujas"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              maxLength={80}
              autoComplete="off"
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-3 text-xs text-slate-500">
            <p>
              Recuerda que este flujo utiliza el sandbox gratuito configurado en el backend. Al finalizar Webpay te redirigiremos al
              resultado y acreditaremos tu wallet automÃ¡ticamente.
            </p>
            <p>
              usuario: <span className="font-medium">{user?.email || "sin sesiÃ³n"}</span>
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
