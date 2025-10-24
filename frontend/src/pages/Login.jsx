import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import Alert from '../components/Alert';
import Loader from '../components/Loader';
import React from 'react';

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
    // Simula una llamada API de inicio de sesión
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
    <div className="max-w-sm mx-auto mt-10 p-4">
      {error && <Alert type="error" message={error} />}
      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1" htmlFor="email">Correo Electrónico</label>
          <input 
            id="email"
            type="email" 
            placeholder="correo@ejemplo.com"
            required 
            className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
            Por favor ingrese un correo electrónico válido.
          </p>
        </div>
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1" htmlFor="password">Contraseña</label>
          <input 
            id="password"
            type="password" 
            placeholder="Contraseña"
            required 
            minLength={6}
            className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
            La contraseña debe tener al menos 6 caracteres.
          </p>
        </div>
        <button 
          type="submit" 
          className="w-full flex items-center justify-center bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:bg-blue-400 disabled:opacity-50 disabled:cursor-not-allowed"
          disabled={isLoading}
        >
          {isLoading ? <Loader /> : 'Iniciar Sesión'}
        </button>
      </form>
    </div>
  );
}
