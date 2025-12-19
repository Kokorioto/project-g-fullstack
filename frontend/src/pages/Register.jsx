import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import Loader from "../components/Loader";
import Alert from "../components/Alert";

export default function Register() {
  const navigate = useNavigate();
  const { register, isAuthenticating } = useAuth();

  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  // INICIO CAMBIO CONFIRMAR CONTRASENA
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  // FIN CAMBIO CONFIRMAR CONTRASENA
  // INICIO CAMBIO TERMINOS Y CONDICIONES
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  // FIN CAMBIO TERMINOS Y CONDICIONES
  const [error, setError] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError("");

    // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
    const strongPwd = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9]).{6,12}$/;
    if (!strongPwd.test(password)) {
      setError("La contrasena debe tener entre 6 y 12 caracteres, incluir letras, numeros y un simbolo");
      return;
    }
    // FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES
    // INICIO CAMBIO CONFIRMAR CONTRASENA
    if (password !== passwordConfirmation) {
      setError("Las contrasenas no coinciden");
      return;
    }
    // FIN CAMBIO CONFIRMAR CONTRASENA
    // INICIO CAMBIO TERMINOS Y CONDICIONES
    if (!acceptedTerms) {
      setError("Debes aceptar los terminos y condiciones");
      return;
    }
    // FIN CAMBIO TERMINOS Y CONDICIONES

    const result = await register({ nombre, email, password, passwordConfirmation, acceptedTerms });
    if (!result.success) {
      setError(result.message || "No se pudo crear tu cuenta");
      return;
    }
    navigate("/");
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 px-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-xl p-8 border border-slate-200">
        <h1 className="text-2xl font-bold mb-2 text-center text-slate-800">Crear cuenta</h1>
        <p className="text-center text-sm text-slate-600 mb-4">
          Ya tienes cuenta?
          <button type="button" className="text-blue-600 hover:underline ml-1" onClick={() => navigate("/login")}>Inicia sesion</button>
        </p>
        {error && <Alert type="error" message={error} />}
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="nombre" className="block text-sm font-medium text-slate-700">Nombre</label>
            <input
              id="nombre"
              type="text"
              value={nombre}
              required
              placeholder="Tu nombre"
              onChange={(e) => setNombre(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-slate-700">Correo Electronico</label>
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
            <label htmlFor="password" className="block text-sm font-medium text-slate-700">Contrasena</label>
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
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Debe tener entre 6 y 12 caracteres, incluir letras, numeros y un simbolo</p>
            {/* FIN CAMBIO REGLA CONTRASENA 6-12 CARACTERES */}
          </div>
          {/* INICIO CAMBIO CONFIRMAR CONTRASENA */}
          <div>
            <label htmlFor="passwordConfirmation" className="block text-sm font-medium text-slate-700">Confirmar contrasena</label>
            <input
              id="passwordConfirmation"
              type="password"
              value={passwordConfirmation}
              required
              // INICIO CAMBIO REGLA CONTRASENA 6-12 CARACTERES
              minLength={6}
              maxLength={12}
              placeholder="********"
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              className="peer w-full mt-1 p-3 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 invalid:border-red-500"
            />
            <p className="invisible peer-invalid:visible text-sm text-red-600 mt-1">Repite la contrasena exactamente igual</p>
          </div>
          {/* FIN CAMBIO CONFIRMAR CONTRASENA */}
          {/* INICIO CAMBIO TERMINOS Y CONDICIONES */}
          <div className="flex items-start gap-2">
            <input
              id="acceptedTerms"
              type="checkbox"
              checked={acceptedTerms}
              required
              onChange={(e) => setAcceptedTerms(e.target.checked)}
              className="mt-1 rounded border-slate-300"
            />
            <label htmlFor="acceptedTerms" className="text-sm text-slate-700">
              He leído y acepto los{" "}
              <Link to="/terminos-y-condiciones" className="font-medium text-blue-600 hover:underline">
                Términos y Condiciones
              </Link>
            </label>
          </div>
          {/* FIN CAMBIO TERMINOS Y CONDICIONES */}
          <button
            type="submit"
            disabled={isAuthenticating}
            className="w-full bg-blue-600 text-white py-3 rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 flex justify-center items-center"
          >
            {isAuthenticating ? <Loader /> : "Crear cuenta"}
          </button>
        </form>
        
      </div>
    </div>
  );
}
