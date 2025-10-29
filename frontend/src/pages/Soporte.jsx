import { useState } from 'react';
import Alert from '../components/Alert';
import React from 'react';

export default function Soporte() {
  const faqs = [
    {
      pregunta: '¿Cómo puedo crear una cuenta?',
      respuesta: 'Para crear una cuenta, haz clic en "Registrarse" y completa el formulario con tus datos.'
    },
    {
      pregunta: '¿Cómo publico un producto?',
      respuesta: 'Para publicar un producto, ve a la sección "Publicar Producto" y llena la información requerida del artículo que deseas vender.'
    },
    {
      pregunta: '¿Cómo puedo contactar al soporte?',
      respuesta: 'Puedes presionar el botón de contacto y enviarnos tu consulta. Te responderemos a la brevedad.'
    }
  ];
  const [openIndex, setOpenIndex] = useState(null);
  const [mensajeEnviado, setMensajeEnviado] = useState(false);

  const toggleFAQ = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  const handleContacto = () => {
    // Simula el envío de una solicitud de soporte
    setMensajeEnviado(true);
  };

  return (
    <div className="max-w-xl mx-auto p-4">
      <h2 className="text-2xl font-bold mb-4">Soporte</h2>
      {mensajeEnviado && <Alert type="success" message="Tu solicitud de soporte ha sido enviada." />}
      <div className="space-y-2 mb-6">
        {faqs.map((faq, index) => (
          <div key={index} className="border-b">
            <button onClick={() => toggleFAQ(index)} className="w-full text-left py-2 flex justify-between items-center">
              <span className="font-medium text-gray-800">{faq.pregunta}</span>
              <span className="text-xl font-bold">{openIndex === index ? '−' : '+'}</span>
            </button>
            {openIndex === index && (
              <p className="pb-2 text-gray-700">{faq.respuesta}</p>
            )}
          </div>
        ))}
      </div>
      <button onClick={handleContacto} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
        Contactar Soporte
      </button>
    </div>
  );
}
