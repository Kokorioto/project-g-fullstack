import React, { useState } from "react";
import { Link, NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import CartDrawer from "./cart/CartDrawer";

const linkStyle = ({ isActive }) =>
  [
    "px-3 py-2 text-sm font-medium rounded-lg transition-colors",
    isActive ? "text-white bg-white/15" : "text-slate-200 hover:text-white hover:bg-white/10",
  ].join(" ");

export default function Navbar() {
  const { user, logout } = useAuth();
  const { cartItems } = useShop();
  const [openCart, setOpenCart] = useState(false);

  return (
    <>
      <nav className="bg-gradient-to-r from-slate-950 via-slate-900 to-slate-800 text-white shadow-md">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link to="/" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500 text-white font-bold">
                G
              </span>
              <span>Project G</span>
            </Link>
            <div className="hidden md:flex items-center gap-1">
              <NavLink to="/" end className={linkStyle}>
                Catalogo
              </NavLink>
              <NavLink to="/soporte" className={linkStyle}>
                Soporte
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
              {user && (user.role === "admin" || user.isSuperadmin) && (
                <NavLink to="/admin" className={linkStyle}>
                  Admin
                </NavLink>
              )}
              <NavLink to="/perfil" className={linkStyle}>
                Perfil
              </NavLink>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {user && (
              <div className="hidden sm:flex items-center text-sm text-slate-200 mr-2">
                <span className="opacity-70 mr-1">Hola,</span>
                <span className="font-semibold">{user.nombre || user.username || user.email}</span>
              </div>
            )}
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
            <Link
              to="/publicar"
              className="hidden sm:inline-flex items-center rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-400 transition-colors"
            >
              Publicar
            </Link>
            {user ? (
              <button
                type="button"
                onClick={logout}
                className="rounded-lg border border-white/20 px-3 py-2 text-sm font-medium text-slate-200 hover:bg-white/10 hover:text-white transition-colors"
              >
                Cerrar sesion
              </button>
            ) : (
              <>
                <NavLink to="/login" className={linkStyle}>
                  Iniciar sesion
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
            <NavLink to="/" end className={linkStyle}>
              Catalogo
            </NavLink>
            <NavLink to="/soporte" className={linkStyle}>
              Soporte
            </NavLink>
            <NavLink to="/publicar" className={linkStyle}>
              Publicar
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
            {user && (user.role === "admin" || user.isSuperadmin) && (
              <NavLink to="/admin" className={linkStyle}>
                Admin
              </NavLink>
            )}
            <NavLink to="/perfil" className={linkStyle}>
              Perfil
            </NavLink>
          </div>
        </div>
      </nav>

      <CartDrawer open={openCart} onClose={() => setOpenCart(false)} />
    </>
  );
}
