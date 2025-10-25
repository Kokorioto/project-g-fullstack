import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import Loader from '../components/Loader';
import Alert from '../components/Alert';

export default function Login() {
  const navigate = useNavigate();
  const { login } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    if (isLoading) return;
    setError('');
    setIsLoading(true);

    setTimeout(() => {
      const success = login(email, password);
      setIsLoading(false);
      if (!success) {
        setError('Correo o contraseña incorrectos');
      } else {
        navigate('/dashboard');
      }
    }, 1000);
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-slate-200">
        <h1 className="text-2xl font-bold mb-6 text-center text-slate-800">Iniciar Sesión en Project G</h1>
        {error && <Alert type="error" message={error} />}
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">Correo Electrónico</label>
            <input
              id="email"
              type="email"
              value={email}
              required
              placeholder="usuario@correo.cl"
              onChange={(e) => setEmail(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Ingresa un correo válido</p>
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">Contraseña</label>
            <input
              id="password"
              type="password"
              value={password}
              required
              minLength={6}
              placeholder="••••••••"
              onChange={(e) => setPassword(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Debe tener al menos 6 caracteres</p>
          </div>
          <button
            type="submit"
            disabled={isLoading}
            className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 flex justify-center items-center"
          >
            {isLoading ? <Loader /> : 'Ingresar'}
          </button>
        </form>
      </div>
    </div>
  );
}
