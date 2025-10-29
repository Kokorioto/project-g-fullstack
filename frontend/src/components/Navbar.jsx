import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useShop } from '../context/ShopContext';
import CartDrawer from './cart/CartDrawer';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { cartItems } = useShop();
  const [openCart, setOpenCart] = useState(false);

  return (
    <nav className="bg-gray-100 p-4 flex justify-between items-center relative z-30">
      <div className="space-x-4">
        <NavLink to="/" end className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Catálogo
        </NavLink>
        <NavLink to="/soporte" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Soporte
        </NavLink>
        <NavLink to="/publicar" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Publicar
        </NavLink>
        <button onClick={() => setOpenCart(true)} className="relative text-gray-600 hover:text-blue-600">
          Carrito
          {cartItems.length > 0 && (
            <span className="ml-2 inline-flex items-center justify-center text-xs px-2 py-0.5 rounded-full bg-blue-600 text-white">
              {cartItems.length}
            </span>
          )}
        </button>
        {user && (
          <>
            <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Dashboard
            </NavLink>
            <NavLink to="/verificacion" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Verificación KYC
            </NavLink>
          </>
        )}
      </div>
      <div className="flex items-center gap-4">
        {user ? (
          <button onClick={logout} className="text-gray-600 hover:text-blue-600">
            Cerrar Sesión
          </button>
        ) : (
          <>
            <NavLink to="/login" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Iniciar Sesión
            </NavLink>
            <NavLink to="/register" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Registrarse
            </NavLink>
          </>
        )}
      </div>
      <CartDrawer open={openCart} onClose={() => setOpenCart(false)} />
    </nav>
  );
}

