import React from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Button from "../components/ui/Button";
import Card, { CardBody, CardTitle } from "../components/ui/Card";

const heroImage =
  "https://images.unsplash.com/photo-1511512578047-dfb367046420?auto=format&fit=crop&w=1400&q=80";

const highlights = [
  {
    title: "Catalogo listo para comprar",
    description: "Filtra articulos digitales, servicios y skins para cerrar compras de forma simple y rapida.",
    cta: { label: "Ver catalogo", to: "/catalogo" },
  },
  {
    title: "Subastas en vivo",
    description: "Participa en eventos en tiempo real con streaming, chat y alertas para no perder ninguna puja.",
    cta: { label: "Explorar subastas", to: "/subasta" },
  },
  {
    title: "Wallet y soporte",
    description: "Recibe notificaciones, gestiona fondos y accede a ayuda directa desde tu panel.",
    cta: { label: "Ir a soporte", to: "/soporte" },
  },
];

export default function Home() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const secureNavigate = (target) => {
    if (!isAuthenticated && (target === "/subasta" || target === "/planes")) {
      navigate("/login");
      return;
    }
    navigate(target);
  };
  const securePath = (target) => (!isAuthenticated && (target === "/subasta" || target === "/planes") ? "/login" : target);

  return (
    <div className="space-y-12">
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-indigo-900 via-indigo-800 to-slate-900 px-6 py-12 shadow-lg">
        <div className="absolute -left-10 top-10 h-32 w-32 rounded-full bg-indigo-500 blur-3xl opacity-40" aria-hidden="true" />
        <div className="absolute -right-10 bottom-4 h-40 w-40 rounded-full bg-emerald-400 blur-3xl opacity-30" aria-hidden="true" />
        <div className="relative grid gap-10 items-center lg:grid-cols-2">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-wide text-indigo-50">
              Marketplace y subastas
            </span>
            <h1 className="text-4xl font-bold text-white sm:text-5xl">Bienvenido a Project G</h1>
            <p className="text-lg text-indigo-100">
              La plataforma donde puedes comprar, vender o subastar articulos digitales y servicios con una experiencia
              pensada para gamers y creadores.
            </p>
            <div className="flex flex-wrap gap-3">
              <Button size="lg" onClick={() => secureNavigate("/catalogo")}>
                Ver catalogo
              </Button>
              <Button
                size="lg"
                variant="secondary"
                className="bg-white/15 text-white border-white/25 hover:bg-white/25 hover:border-white/40"
                onClick={() => secureNavigate("/subasta")}
              >
                Ver subastas en vivo
              </Button>
            </div>
            {!isAuthenticated && (
              <div className="flex flex-wrap items-center gap-3 text-sm text-indigo-100">
                <Link to="/login" className="underline decoration-indigo-200 underline-offset-4 hover:text-white">
                  Iniciar sesion
                </Link>
                <span className="hidden h-4 w-px bg-white/30 sm:inline-block" aria-hidden="true" />
                <Link
                  to="/register"
                  className="inline-flex items-center gap-2 rounded-full border border-white/25 px-3 py-1.5 font-semibold text-white hover:bg-white/10"
                >
                  Crear cuenta
                </Link>
              </div>
            )}
          </div>
          <div className="relative">
            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-white/5 shadow-2xl backdrop-blur">
              <img src={heroImage} alt="Ilustracion de comunidad comprando y subastando en linea" className="h-full w-full object-cover" />
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {highlights.map((item) => (
          <Card key={item.title} className="h-full">
            <CardBody className="space-y-3">
              <CardTitle className="text-xl">{item.title}</CardTitle>
              <p className="text-sm text-slate-600">{item.description}</p>
              <Link
                to={securePath(item.cta.to)}
                className="inline-flex items-center text-sm font-semibold text-indigo-600 hover:text-indigo-500"
              >
                {item.cta.label}
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  className="h-4 w-4 ml-1"
                  viewBox="0 0 20 20"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <path
                    fillRule="evenodd"
                    d="M10.293 3.293a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414-1.414L13.586 11H4a1 1 0 110-2h9.586l-3.293-3.293a1 1 0 010-1.414z"
                    clipRule="evenodd"
                  />
                </svg>
              </Link>
            </CardBody>
          </Card>
        ))}
      </section>
    </div>
  );
}
