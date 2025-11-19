import React from "react";
import { useAuth } from "../context/AuthContext";
import { Link } from "react-router-dom";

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
      "3 publicaciones activas",
      "Chat protegido con compradores",
      "Protección básica de pagos",
      "Acceso a subastas públicas",
    ],
    cta: "Seguir con mi plan",
  },
  {
    id: "pro",
    title: "Plan Pro",
    price: 5000,
    highlight: true,
    description: "Optimizado para vendedores frecuentes que necesitan prioridad y reportes.",
    features: [
      "Publicaciones ilimitadas",
      "Soporte prioritario 24/7",
      "Comisión reducida en ventas",
      "Estadísticas de rendimiento",
      "Subastas privadas protegidas",
    ],
    cta: "Suscribirme",
  },
];

export default function Planes() {
  const { user } = useAuth();

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-10">
      <header className="text-center space-y-3">
        <p className="text-sm font-semibold text-indigo-500 uppercase tracking-widest">Planes disponibles</p>
        <h1 className="text-3xl font-semibold text-slate-900">Elige cómo crecer en Project G</h1>
        <p className="text-sm text-slate-500 max-w-2xl mx-auto">
          Mantuvimos la estructura en solo dos planes para que sea sencillo decidir. Todos los importes se muestran en CLP.
        </p>
      </header>

      <section className="grid gap-6 md:grid-cols-2">
        {plans.map((plan) => (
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
                  <span className="mt-1 inline-flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white text-[10px]">✓</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                className={[
                  "rounded-xl px-5 py-3 text-sm font-semibold transition-colors",
                  plan.highlight
                    ? "bg-indigo-600 text-white hover:bg-indigo-500"
                    : "bg-slate-900 text-white hover:bg-slate-800",
                ].join(" ")}
              >
                {plan.cta}
              </button>
              {!user && (
                <Link to="/register" className="text-center text-xs text-slate-500 hover:text-slate-700">
                  ¿Aún no tienes cuenta? Regístrate gratis
                </Link>
              )}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
