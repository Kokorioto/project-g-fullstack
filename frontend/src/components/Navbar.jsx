import { NavLink } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import React from 'react';

export default function Navbar() {
  const { user, logout } = useAuth();

  return (
    <nav className="bg-gray-100 p-4 flex justify-between items-center">
      <div className="space-x-4">
        <NavLink to="/" end className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Catálogo
        </NavLink>
        <NavLink to="/soporte" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Soporte
        </NavLink>
        <NavLink to="/carrito" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
          Carrito
        </NavLink>
        {user && (
          <>
            <NavLink to="/dashboard" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Dashboard
            </NavLink>
            <NavLink to="/publicar" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Publicar Producto
            </NavLink>
            <NavLink to="/verificacion" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
              Verificación KYC
            </NavLink>
          </>
        )}
      </div>
      <div>
        {user ? (
          <button onClick={logout} className="text-gray-600 hover:text-blue-600">
            Cerrar Sesión
          </button>
        ) : (
          <NavLink to="/login" className={({ isActive }) => isActive ? 'text-blue-600 font-semibold' : 'text-gray-600 hover:text-blue-600'}>
            Iniciar Sesión
          </NavLink>
        )}
      </div>
    </nav>
  );
}
