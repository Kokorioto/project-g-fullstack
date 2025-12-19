import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Navbar from './components/Navbar';
import Login from './pages/Login';
import Register from './pages/Register';
import Catalogo from './pages/Catalogo';
import PublicarProducto from './pages/PublicarProducto';
import ProductDetail from './pages/ProductDetail';
import Dashboard from './pages/Dashboard';
import Perfil from './pages/Perfil.jsx';
import AdminPanel from './pages/AdminPanel';
import Soporte from './pages/Soporte';
import PaymentResult from './pages/PaymentResult.jsx';
import Notifications from './pages/Notifications.jsx';
import OrdersMine from './pages/OrdersMine.jsx';
import OrdersSales from './pages/OrdersSales.jsx';
import React from 'react';
import OrderDetail from './pages/OrderDetail.jsx';
import BuyOrders from './pages/BuyOrders.jsx';
import DisputesPanel from './pages/DisputesPanel.jsx';
import PublicProfile from './pages/PublicProfile.jsx';
import Wallet from './pages/Wallet.jsx';
import AdminPayouts from './pages/AdminPayouts.jsx';
import Subasta from './pages/Subasta.jsx';
import Planes from './pages/Planes.jsx';
import RecargarSaldo from './pages/RecargarSaldo.jsx';
import TermsAndConditions from './pages/TermsAndConditions.jsx';
import MainLayout from './components/layout/MainLayout';
import Home from './pages/Home.jsx';
import { ENABLE_PURCHASE_ORDERS } from './config/features.js';
import ProtectedRoute from './components/ProtectedRoute.jsx';

export default function App() {
  const { user } = useAuth();
  const isAdmin = user && (user.role === 'admin' || user.isSuperadmin);
  const canModerate = user && (user.role === 'admin' || user.role === 'moderator' || user.isSuperadmin);
  return (
    <>
      <Navbar />
      <MainLayout>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/catalogo" element={<Catalogo />} />
          <Route path="/login" element={user ? <Navigate to="/" /> : <Login />} />
          <Route path="/register" element={user ? <Navigate to="/" /> : <Register />} />
          <Route
            path="/dashboard"
            element={(
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/publicar"
            element={(
              <ProtectedRoute>
                <PublicarProducto />
              </ProtectedRoute>
            )}
          />
          <Route path="/productos/:id" element={<ProductDetail />} />
          <Route
            path="/orden/:id"
            element={(
              <ProtectedRoute>
                <OrderDetail />
              </ProtectedRoute>
            )}
          />
          {/* INICIO CAMBIO ELIMINAR CARRITO: rutas de carrito/checkout removidas */}
          {/* FIN CAMBIO ELIMINAR CARRITO */}
          <Route
            path="/perfil"
            element={(
              <ProtectedRoute>
                <Perfil />
              </ProtectedRoute>
            )}
          />
          <Route path="/pago" element={<PaymentResult />} />
          <Route path="/payment-result" element={<PaymentResult />} />
          <Route
            path="/notificaciones"
            element={(
              <ProtectedRoute>
                <Notifications />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/compras"
            element={(
              <ProtectedRoute>
                <OrdersMine />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/ventas"
            element={(
              <ProtectedRoute>
                <OrdersSales />
              </ProtectedRoute>
            )}
          />
          {ENABLE_PURCHASE_ORDERS && (
            <Route
              path="/buy-orders"
              element={(
                <ProtectedRoute>
                  <BuyOrders />
                </ProtectedRoute>
              )}
            />
          )}
          <Route
            path="/admin"
            element={(
              <ProtectedRoute>
                {isAdmin ? <AdminPanel /> : <Navigate to="/" />}
              </ProtectedRoute>
            )}
          />
          <Route
            path="/admin/disputas"
            element={(
              <ProtectedRoute>
                {canModerate ? <DisputesPanel /> : <Navigate to="/" />}
              </ProtectedRoute>
            )}
          />
          <Route
            path="/admin/retiros"
            element={(
              <ProtectedRoute>
                {isAdmin ? <AdminPayouts /> : <Navigate to="/" />}
              </ProtectedRoute>
            )}
          />
          <Route path="/soporte" element={<Soporte />} />
          <Route path="/perfil-publico/:id" element={<PublicProfile />} />
          <Route
            path="/finanzas"
            element={(
              <ProtectedRoute>
                <Wallet />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/subasta"
            element={(
              <ProtectedRoute>
                <Subasta />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/planes"
            element={(
              <ProtectedRoute>
                <Planes />
              </ProtectedRoute>
            )}
          />
          <Route
            path="/recargar"
            element={(
              <ProtectedRoute>
                <RecargarSaldo />
              </ProtectedRoute>
            )}
          />
          <Route path="/terminos-y-condiciones" element={<TermsAndConditions />} />
          <Route path="*" element={<Navigate to="/" />} />
        </Routes>
      </MainLayout>
    </>
  );
}
