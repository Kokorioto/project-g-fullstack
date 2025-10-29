import { useState, useEffect } from 'react';
import Loader from '../components/Loader';
import Alert from '../components/Alert';
import React from 'react';

export default function Verificacion() {
  const [step, setStep] = useState(1);
  const [nombre, setNombre] = useState('');
  const [identificacion, setIdentificacion] = useState('');
  const [file, setFile] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let timer;
    if (step === 3) {
      // Simula el proceso de verificación (delay)
      timer = setTimeout(() => {
        setStep(4);
      }, 2000);
    }
    return () => clearTimeout(timer);
  }, [step]);

  const handleNext = () => {
    setError('');
    if (!nombre.trim() || !identificacion.trim()) {
      setError('Por favor completa el formulario.');
      return;
    }
    setStep(2);
  };

  const handleVerify = () => {
    if (!file) {
      setError('Por favor sube tu documento de identidad.');
      return;
    }
    setError('');
    setStep(3);
  };

  const displayStep = step < 4 ? step : 3;
  const totalSteps = 3;

  return (
    <div className="max-w-md mx-auto p-4">
      <h2 className="text-xl font-bold mb-4">Verificación de Identidad</h2>
      <p className="mb-4 text-sm text-gray-700">Paso {displayStep} de {totalSteps}</p>
      {error && <Alert type="error" message={error} />}
      {step === 1 && (
        <div>
          <div className="mb-4">
            <label htmlFor="nombre" className="block text-sm font-medium mb-1">Nombre Completo</label>
            <input 
              id="nombre"
              type="text" 
              placeholder="Nombre completo"
              className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              required 
            />
            <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
              Ingrese su nombre completo.
            </p>
          </div>
          <div className="mb-4">
            <label htmlFor="identificacion" className="block text-sm font-medium mb-1">Número de Identificación</label>
            <input 
              id="identificacion"
              type="text"
              placeholder="Identificación"
              className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
              value={identificacion}
              onChange={(e) => setIdentificacion(e.target.value)}
              required 
            />
            <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
              Ingrese su número de identificación.
            </p>
          </div>
          <button onClick={handleNext} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            Siguiente
          </button>
        </div>
      )}
      {step === 2 && (
        <div>
          <div className="mb-4">
            <label htmlFor="documento" className="block text-sm font-medium mb-1">Documento de Identidad</label>
            <input 
              id="documento"
              type="file"
              accept="image/*,application/pdf"
              className="block w-full text-sm text-gray-700"
              onChange={(e) => setFile(e.target.files[0] || null)}
              required 
            />
          </div>
          <button onClick={handleVerify} disabled={!file} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:bg-blue-400 disabled:cursor-not-allowed">
            Verificar
          </button>
        </div>
      )}
      {step === 3 && (
        <div className="flex flex-col items-center">
          <Loader />
          <p className="mt-2 text-gray-700">Verificando información...</p>
        </div>
      )}
      {step === 4 && (
        <div className="text-center">
          <div className="text-4xl text-green-600 mb-3">✔</div>
          <p className="text-lg text-gray-800 font-medium">¡Tu identidad ha sido verificada!</p>
        </div>
      )}
    </div>
  );
}
