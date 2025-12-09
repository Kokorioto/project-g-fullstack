import React, { useState } from "react";
import Alert from "../components/Alert";
import { sendSupportMessage } from "../services/api";

export default function Soporte() {
  const faqs = [
    {
      pregunta: "¿Cómo puedo crear una cuenta?",
      respuesta: 'Para crear una cuenta, haz clic en "Registrarse" y completa el formulario con tus datos.',
    },
    {
      pregunta: "¿Cómo publico un producto?",
      respuesta:
        'Para publicar un producto, ve a la sección "Publicar Producto" y llena la información requerida del artículo que deseas vender.',
    },
    {
      pregunta: "¿Cómo puedo contactar al soporte?",
      respuesta: "Puedes presionar el botón de contacto y enviarnos tu consulta. Te responderemos a la brevedad.",
    },
  ];

  const [openIndex, setOpenIndex] = useState(null);
  const [mensajeEnviado, setMensajeEnviado] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const toggleFAQ = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  const handleContacto = () => {
    setFormVisible((prev) => !prev);
  };

  const validateEmail = (value) => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(String(value).toLowerCase());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setMensajeEnviado(false);
    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSubject = subject.trim();
    const trimmedMessage = message.trim();
    if (!trimmedName || !trimmedEmail || !trimmedSubject || !trimmedMessage) {
      setError("Completa todos los campos antes de enviar.");
      return;
    }
    if (!validateEmail(trimmedEmail)) {
      setError("Ingresa un correo electrónico válido.");
      return;
    }
    try {
      setLoading(true);
      await sendSupportMessage({
        name: trimmedName,
        email: trimmedEmail,
        subject: trimmedSubject,
        message: trimmedMessage,
      });
      setMensajeEnviado(true);
      setError("");
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError("No se pudo enviar tu solicitud de soporte. Inténtalo más tarde.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto p-4">
      <h2 className="text-2xl font-bold mb-4">Soporte</h2>
      {mensajeEnviado && <Alert type="success" message="Tu solicitud de soporte ha sido enviada." />}
      {error && <Alert type="error" message={error} />}

      <div className="space-y-2 mb-6">
        {faqs.map((faq, index) => (
          <div key={faq.pregunta} className="border-b">
            <button
              onClick={() => toggleFAQ(index)}
              className="w-full text-left py-2 flex justify-between items-center"
            >
              <span className="font-medium text-gray-800">{faq.pregunta}</span>
              <span className="text-xl font-bold">{openIndex === index ? "−" : "+"}</span>
            </button>
            {openIndex === index && <p className="pb-2 text-gray-700">{faq.respuesta}</p>}
          </div>
        ))}
      </div>

      <button onClick={handleContacto} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
        {formVisible ? "Cerrar formulario" : "Contactar Soporte"}
      </button>

      {formVisible && (
        <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
          <div>
            <label className="block text-sm font-medium text-gray-700">Nombre</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              placeholder="Tu nombre"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Correo electrónico</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              placeholder="tu@email.com"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Asunto</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              placeholder="Motivo de la consulta"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700">Mensaje</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              className="mt-1 w-full rounded border border-gray-300 px-3 py-2"
              placeholder="Describe tu consulta"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={loading}
              className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-70"
            >
              {loading ? "Enviando..." : "Enviar consulta"}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
