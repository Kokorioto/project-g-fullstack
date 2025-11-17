import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { requestPasswordReset, confirmPasswordReset } from '../services/api';
import Loader from '../components/Loader';
import Alert from '../components/Alert';

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState('request');
  const [email, setEmail] = useState('');
  const [confirmEmail, setConfirmEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleRequest = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (!email || email !== confirmEmail) {
      setError('El correo y su confirmacion deben coincidir');
      return;
    }
    setLoading(true);
    try {
      const { data } = await requestPasswordReset(email);
      setMessage(data?.message || 'Codigo enviado (usa 0000)');
      setStep('code');
    } catch (err) {
      setError(err?.response?.data?.message || 'No pudimos procesar la solicitud');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (event) => {
    event.preventDefault();
    setError('');
    setMessage('');
    if (password !== confirmPassword) {
      setError('La nueva contrasena no coincide con la confirmacion');
      return;
    }
    setLoading(true);
    try {
      const { data } = await confirmPasswordReset({ email, code, password });
      setMessage(data?.message || 'Contrasena actualizada');
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err?.response?.data?.message || 'No pudimos actualizar la contrasena');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-slate-200">
        <h1 className="text-2xl font-bold mb-2 text-center text-slate-800">Recuperar contrasena</h1>
        <p className="text-center text-sm text-slate-600 mb-4">
          Ingresa tu correo y sigue los pasos para crear una nueva contrasena.
        </p>
        {error && <Alert type="error" message={error} />}
        {message && <Alert type="success" message={message} />}

        {step === 'request' && (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Correo</label>
              <input
                type="email"
                value={email}
                required
                onChange={(e) => setEmail(e.target.value)}
                className="w-full mt-1 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Confirmar correo</label>
              <input
                type="email"
                value={confirmEmail}
                required
                onChange={(e) => setConfirmEmail(e.target.value)}
                className="w-full mt-1 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 flex justify-center"
            >
              {loading ? <Loader /> : 'Enviar codigo'}
            </button>
          </form>
        )}

        {step === 'code' && (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Codigo recibido</label>
              <input
                type="text"
                value={code}
                required
                onChange={(e) => setCode(e.target.value)}
                className="w-full mt-1 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                placeholder="Ingresa 0000 (prueba)"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Nueva contrasena</label>
              <input
                type="password"
                value={password}
                required
                onChange={(e) => setPassword(e.target.value)}
                className="w-full mt-1 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
                placeholder="Debe tener 10 caracteres y simbolos"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Confirmar contrasena</label>
              <input
                type="password"
                value={confirmPassword}
                required
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full mt-1 p-3 border border-slate-300 rounded-xl focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-emerald-600 text-white py-3 rounded-xl hover:bg-emerald-700 transition-all disabled:opacity-50 flex justify-center"
            >
              {loading ? <Loader /> : 'Actualizar contrasena'}
            </button>
          </form>
        )}

        <div className="mt-6 text-center text-sm">
          <button type="button" className="text-blue-600 hover:underline" onClick={() => navigate('/login')}>
            Volver al inicio de sesion
          </button>
        </div>
      </div>
    </div>
  );
}
