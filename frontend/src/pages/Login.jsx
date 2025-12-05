import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loader from "../components/Loader";
import Alert from "../components/Alert";

export default function Login() {
  const navigate = useNavigate();
  const { login, isAuthenticating } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
    if (!password || password.length < 6 || password.length > 12) {
      setError("La contraseña debe tener entre 6 y 12 caracteres");
      return;
    }
    // FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES

    const result = await login(email, password);

    if (!result.success) {
      // INICIO CAMBIO CORRECCIÓN DE ORTOGRAFÍA
      setError(result.message || "Correo o contraseña incorrectos");
      // FIN CAMBIO CORRECCIÓN DE ORTOGRAFÍA
      return;
    }

    navigate("/");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-slate-200">
        <h1 className="text-2xl font-bold mb-2 text-center text-slate-800">Iniciar sesión en Project G</h1>
        <p className="text-center text-sm text-slate-600 mb-4">
          {/* INICIO CAMBIO CORRECCIÓN DE ORTOGRAFÍA */}
          ¿No tienes cuenta?
          {/* FIN CAMBIO CORRECCIÓN DE ORTOGRAFÍA */}
          <button type="button" className="text-blue-600 hover:underline ml-1" onClick={() => navigate("/register")}>Regístrate</button>
        </p>
        {error && <Alert type="error" message={error} />}
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">Correo electrónico</label>
            <input
              id="email"
              type="email"
              value={email}
              required
              placeholder="usuario@correo.cl"
              onChange={(e) => setEmail(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Ingresa un correo valido</p>
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">Contraseña</label>
            <input
              id="password"
              type="password"
              value={password}
              required
              // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
              minLength={6}
              maxLength={12}
              placeholder="********"
              onChange={(e) => setPassword(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Debe tener entre 6 y 12 caracteres</p>
            {/* FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES */}
          </div>
          <button
            type="submit"
            disabled={isAuthenticating}
            className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 flex justify-center items-center"
          >
            {isAuthenticating ? <Loader /> : "Ingresar"}
          </button>
        </form>
      </div>
    </div>
  );
}
