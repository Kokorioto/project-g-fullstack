import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import CartDrawer from "./cart/CartDrawer";
import NotificationBell from "./NotificationBell.jsx";

const linkStyle = ({ isActive }) =>
  [
    "px-3 py-2 text-sm font-medium rounded-lg transition-colors",
    isActive ? "text-white bg-white/15" : "text-slate-200 hover:text-white hover:bg-white/10",
  ].join(" ");

const BALANCE_KEYS = ["balance_clp", "balance", "walletBalance", "saldo", "saldo_clp"];
const WALLET_SIM_KEY = "project-g-auction-wallet";
const balanceFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const publicLinks = [
  { to: "/", label: "Catálogo", exact: true },
  { to: "/subasta", label: "Subasta" },
  { to: "/planes", label: "Planes" },
  { to: "/soporte", label: "Soporte" },
];

const MenuSection = ({ title, links, onNavigate }) => {
  if (!links || links.length === 0) return null;
  return (
    <div className="px-2 py-2">
      <p className="px-2 text-[0.65rem] font-semibold uppercase tracking-wide text-slate-400">{title}</p>
      <div className="mt-1 flex flex-col">
        {links.map((link) => (
          <Link
            key={link.to}
            to={link.to}
            onClick={onNavigate}
            className="rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-100"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </div>
  );
};

export default function Navbar() {
  const { user, logout, refreshCurrentUser } = useAuth();
  const { cartItems } = useShop();
  const [openCart, setOpenCart] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [refreshingUser, setRefreshingUser] = useState(false);
  const menuRef = useRef(null);
  const isAdmin = user && (user.role === "admin" || user.isSuperadmin);
  const canModerate = user && (user.role === "admin" || user.role === "moderator" || user.isSuperadmin);

  const userBalance = useMemo(() => {
    if (typeof window === "undefined") return 0;
    let base = 0;
    if (user) {
      for (const key of BALANCE_KEYS) {
        if (user[key] == null) continue;
        const numeric = Number(user[key]);
        if (!Number.isNaN(numeric)) {
          base = numeric;
          break;
        }
      }
    }
    try {
      const stored = window.localStorage.getItem(WALLET_SIM_KEY);
      const extra = Number(stored);
      if (!Number.isNaN(extra)) {
        base += extra;
      }
    } catch {
      /* ignore */
    }
    return base;
  }, [user]);
  const userBalanceLabel = balanceFormatter.format(userBalance);

  useEffect(() => {
    const handleClick = (event) => {
      if (!menuRef.current) return;
      if (!menuRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", handleClick);
    return () => window.removeEventListener("mousedown", handleClick);
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const toggleMenu = () => setMenuOpen((prev) => !prev);

  const initials =
    (user?.nombre?.trim() || user?.username?.trim() || user?.email?.trim() || "").charAt(0).toUpperCase() || "G";

  const handleRefreshBalance = async () => {
    setRefreshingUser(true);
    try {
      await refreshCurrentUser();
    } catch (err) {
      console.warn("No se pudo actualizar el usuario", err);
    } finally {
      setRefreshingUser(false);
    }
  };

  const activityLinks = [
    { to: "/dashboard", label: "Resumen general" },
    { to: "/compras", label: "Mis compras" },
    { to: "/ventas", label: "Mis ventas" },
    { to: "/notificaciones", label: "Notificaciones" },
  ];

  const toolsLinks = [
    { to: "/buy-orders", label: "Órdenes de compra" },
    { to: "/publicar", label: "Publicar un artículo" },
    { to: "/finanzas", label: "Finanzas y retiros" },
    { to: "/perfil", label: "Perfil y seguridad" },
    { to: "/planes", label: "Planes" },
  ];

  const supportLinks = [
    ...(isAdmin ? [{ to: "/admin", label: "Panel administrativo" }] : []),
    ...(canModerate ? [{ to: "/admin/disputas", label: "Centro de disputas" }] : []),
    ...(isAdmin ? [{ to: "/admin/retiros", label: "Pagos pendientes" }] : []),
    { to: "/soporte", label: "Soporte" },
  ];

  const renderLinks = (links) =>
    links.map((link) => (
      <NavLink key={link.to} to={link.to} end={link.exact} className={linkStyle}>
        {link.label}
      </NavLink>
    ));

  return (
    <>
      <nav className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 text-sm font-bold text-white shadow">
                PG
              </span>
              <span className="text-base font-semibold tracking-tight text-white">Project G</span>
            </Link>
            <div className="hidden md:flex items-center gap-1">{renderLinks(publicLinks)}</div>
          </div>

          <div className="flex items-center gap-3">
            {user && <NotificationBell />}
            <button
              type="button"
              onClick={() => setOpenCart(true)}
              className="relative inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-medium text-slate-200 hover:text-white hover:bg-white/10"
            >
              Carrito
              {cartItems.length > 0 && (
                <span className="ml-2 inline-flex items-center justify-center rounded-full bg-indigo-500 px-2 py-0.5 text-xs font-semibold text-white">
                  {cartItems.length}
                </span>
              )}
            </button>
            {user && (
              <Link
                to="/publicar"
                className="hidden sm:inline-flex items-center rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-400 transition-colors"
              >
                Publicar
              </Link>
            )}
            {user ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={toggleMenu}
                  className="inline-flex items-center gap-2 rounded-full border border-white/20 px-2 py-1 text-sm font-medium text-slate-200 hover:bg-white/10"
                >
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/20 text-base font-semibold">
                    {initials}
                  </span>
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    className={`h-4 w-4 transition ${menuOpen ? "rotate-180" : ""}`}
                    viewBox="0 0 20 20"
                    fill="currentColor"
                  >
                    <path
                      fillRule="evenodd"
                      d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                      clipRule="evenodd"
                    />
                  </svg>
                </button>
                {menuOpen && (
                  <div className="absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white text-slate-800 shadow-2xl">
                    <div className="border-b border-slate-100 px-4 py-3 space-y-1">
                      <p className="text-sm font-semibold">{user.nombre || user.username || user.email}</p>
                      <p className="text-xs text-slate-500">Rol: {user.role}</p>
                      <div className="text-xs text-slate-600">
                        <p className="font-semibold text-slate-500">Saldo CLP</p>
                        <p className="flex items-center justify-between text-sm font-semibold text-slate-900">
                          <span>{userBalanceLabel}</span>
                          <button
                            type="button"
                            onClick={handleRefreshBalance}
                            disabled={refreshingUser}
                            aria-label="Actualizar saldo"
                            className="ml-2 inline-flex items-center rounded-full p-1 text-slate-400 hover:text-slate-600 disabled:opacity-50"
                          >
                            <svg
                              viewBox="0 0 24 24"
                              xmlns="http://www.w3.org/2000/svg"
                              className={`h-4 w-4 ${refreshingUser ? "animate-spin" : ""}`}
                            >
                              <path
                                d="M4 4v6h6M20 20v-6h-6"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                              <path
                                d="M5 13a7 7 0 0 0 11 5m3-7a7 7 0 0 0-11-5"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              />
                            </svg>
                          </button>
                        </p>
                      </div>
                      <Link
                        to="/recargar"
                        onClick={closeMenu}
                        className="inline-flex items-center justify-center rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
                      >
                        Recargar saldo
                      </Link>
                    </div>
                    <MenuSection title="Mi actividad" links={activityLinks} onNavigate={closeMenu} />
                    <MenuSection title="Herramientas" links={toolsLinks} onNavigate={closeMenu} />
                    <MenuSection title="Soporte / Staff" links={supportLinks} onNavigate={closeMenu} />
                    <div className="border-t border-slate-100 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => {
                          closeMenu();
                          logout();
                        }}
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cerrar sesión
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <NavLink to="/login" className={linkStyle}>
                  Iniciar sesión
                </NavLink>
                <Link
                  to="/register"
                  className="inline-flex items-center rounded-lg bg-white px-4 py-2 text-sm font-semibold text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Registrarse
                </Link>
              </>
            )}
          </div>
        </div>

        <div className="md:hidden border-t border-white/10 bg-slate-900/60 backdrop-blur">
          <div className="max-w-6xl mx-auto px-4 py-2 flex items-center gap-2 overflow-x-auto">
            {renderLinks(publicLinks)}
            {user && (
              <>
                <NavLink to="/publicar" className={linkStyle}>
                  Publicar
                </NavLink>
                <NavLink to="/finanzas" className={linkStyle}>
                  Finanzas
                </NavLink>
                <NavLink to="/dashboard" className={linkStyle}>
                  Dashboard
                </NavLink>
                <NavLink to="/compras" className={linkStyle}>
                  Mis compras
                </NavLink>
                <NavLink to="/ventas" className={linkStyle}>
                  Mis ventas
                </NavLink>
                <NavLink to="/notificaciones" className={linkStyle}>
                  Notificaciones
                </NavLink>
              </>
            )}
          </div>
        </div>
      </nav>

      <CartDrawer open={openCart} onClose={() => setOpenCart(false)} />
    </>
  );
}
