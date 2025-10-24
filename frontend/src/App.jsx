import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Catalogo from './pages/Catalogo';
import PublicarProducto from './pages/PublicarProducto';
import Dashboard from './pages/Dashboard';
import Carrito from './pages/Carrito';
import Verificacion from './pages/Verificacion';
import Soporte from './pages/Soporte';
import React from 'react';

export default function App() {
  const { user } = useAuth();
  return (
    <>
      <Navbar />
      <Routes>
        <Route path="/" element={<Catalogo />} />
        <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
        <Route path="/dashboard" element={user ? <Dashboard /> : <Navigate to="/login" />} />
        <Route path="/publicar" element={user ? <PublicarProducto /> : <Navigate to="/login" />} />
        <Route path="/carrito" element={<Carrito />} />
        <Route path="/verificacion" element={user ? <Verificacion /> : <Navigate to="/login" />} />
        <Route path="/soporte" element={<Soporte />} />
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </>
  );
}
