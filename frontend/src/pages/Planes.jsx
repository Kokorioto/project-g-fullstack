import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { Link } from "react-router-dom";
import { getMyPlan, subscribePlan } from "../services/api";
import { redirectToWebpay } from "../utils/webpay";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const plans = [
  {
    id: "free",
    title: "Plan Gratuito",
    price: 0,
    description: "Publica y vende sin costo fijo. Ideal para comenzar en Project G.",
    features: [
      "3 publicaci?nes activas",
      "Chat protegido con compradores",
      "Protección básica de pagos",
      "Acceso a subastas públicas",
    ],
  },
  {
    id: "pro",
    title: "Plan Pro",
    price: 5000,
    highlight: true,
    description: "Optimizado para vendedores frecuentes que necesitan prioridad y reportes.",
    features: [
      "Publicaci?nes ilimitadas",
      "Soporte prioritario 24/7",
      "Comisión reducida en ventas",
      "Estadísticas de rendimiento",
      "Subastas privadas protegidas",
    ],
  },
];

export default function Planes() {
  const { user, refreshUser } = useAuth();
  const { addToast } = useToast();
  const [planInfo, setPlanInfo] = useState(null);
  const [busyPlan, setBusyPlan] = useState("");

  const currentPlan = useMemo(() => planInfo?.plan || user?.premium_plan || "free", [planInfo, user]);
  const freeIsActive = currentPlan === "free" || currentPlan === "pro";

  useEffect(() => {
    if (!user) return;
    getMyPlan()
      .then(({ data }) => setPlanInfo(data))
      .catch(() => {});
  }, [user]);

  const handleSubscribe = async (planId) => {
    if (!user) {
      addToast("Inicia sesión para suscribirte", "warning");
      return;
    }
    setBusyPlan(planId);
    try {
      const { data } = await subscribePlan(planId, "webpay");
      if (data?.url && data?.token) {
        addToast("Redirigiendo a Webpay para completar tu suscripción", "info");
        redirectToWebpay(data.url, data.token);
        return;
      }
      addToast("Suscripción actualizada", "success");
      setPlanInfo(data);
      refreshUser?.();
    } catch (err) {
      const msg = err?.response?.data?.message || "No pudimos procesar la suscripción";
      addToast(msg, "error");
    } finally {
      setBusyPlan("");
    }
  };

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-10">
      <header className="text-center space-y-3">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-widest">Planes disponibles</p>
        <h1 className="text-3xl font-semibold text-slate-900">Elige cómo crecer en Project G</h1>
        <p className="text-sm text-slate-500 max-w-2xl mx-auto">
          Mantuvimos la estructura en solo dos planes para que sea sencillo decidir. Todos los importes se muestran en
          CLP.
        </p>
        {user && (
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-4 py-2 text-sm text-slate-700">
            <span>Tu plan actual:</span>
            <span
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                currentPlan === "pro" ? "bg-indigo-600 text-white" : "bg-emerald-100 text-emerald-700"
              }`}
            >
              {currentPlan === "pro" ? "Plan Pro" : "Plan Gratuito"}
            </span>
          </div>
        )}
      </header>

      <section className="grid gap-6 md:grid-cols-2">
        {plans.map((plan) => {
          const isActive = (plan.id === "free" && freeIsActive) || currentPlan === plan.id;
          return (
            <article
              key={plan.id}
              className={[
                "rounded-3xl border p-6 shadow-sm flex flex-col",
                plan.highlight ? "border-indigo-300 bg-indigo-50" : "border-slate-200 bg-white",
              ].join(" ")}
            >
              <p className="text-sm font-semibold text-slate-500 uppercase tracking-widest">{plan.title}</p>
              <div className="mt-4">
                <p className="text-4xl font-semibold text-slate-900">
                  {currencyFormatter.format(plan.price)}
                  <span className="text-base font-normal text-slate-500 ml-1">CLP / mes</span>
                </p>
                <p className="text-sm text-slate-500 mt-1">{plan.description}</p>
              </div>
              <ul className="mt-6 flex-1 space-y-3 text-sm text-slate-700">
                {plan.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2">
                    <span className="mt-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white text-[10px]">
                      ✓
                    </span>
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex flex-col gap-3">
                {isActive ? (
                  <span className="rounded-xl bg-emerald-100 text-emerald-700 px-4 py-2 text-center text-sm font-semibold">
                    Plan activo
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleSubscribe(plan.id)}
                    disabled={busyPlan === plan.id}
                    className={[
                      "rounded-xl px-5 py-3 text-sm font-semibold transition-colors",
                      plan.highlight
                        ? "bg-indigo-600 text-white hover:bg-indigo-500"
                        : "bg-slate-900 text-white hover:bg-slate-800",
                      busyPlan === plan.id ? "opacity-60 cursor-not-allowed" : "",
                    ].join(" ")}
                  >
                    {busyPlan === plan.id ? "Redirigiendo..." : "Suscribirme con Webpay"}
                  </button>
                )}
                {!user && (
                  <Link to="/register" className="text-center text-xs text-slate-500 hover:text-slate-700">
                    ¿Aún no tienes cuenta? Regístrate gratis
                  </Link>
                )}
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
}
