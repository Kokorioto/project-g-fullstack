import { useState } from 'react';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import React from 'react';


export default function PublicarProducto() {
  // Estados para los campos del formulario
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [categoria, setCategoria] = useState('Cuenta');  // valor por defecto
  const [precio, setPrecio] = useState('');
  const [imagenPreview, setImagenPreview] = useState(null);
  
  // Estados para feedback de envío
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  
  // Manejador de cambio de imagen (archivo a vista previa)
  const handleImageChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Generar URL temporal para la imagen seleccionada
      const previewUrl = URL.createObjectURL(file);
      setImagenPreview(previewUrl);
    } else {
      // Si se elimina la selección
      setImagenPreview(null);
    }
  };
  
  // Manejador de envío del formulario
  const handleSubmit = (e) => {
    e.preventDefault();
    setSuccess(false);       // resetear éxito en cada intento
    setSubmitted(true);      // marcar que se intentó enviar
    // Verificar campos requeridos
    if (!titulo || !descripcion || !precio || !imagenPreview) {
      // Si alguno está vacío, no avanzamos (los mensajes de error se mostrarán por CSS/estado)
      return;
    }
    // Si todos los campos obligatorios están llenos:
    setLoading(true);
    // Simular llamada a backend con un retraso
    setTimeout(() => {
      setLoading(false);
      setSuccess(true);
      setSubmitted(false);
      // Limpiar campos tras éxito
      setTitulo('');
      setDescripcion('');
      setCategoria('Cuenta');
      setPrecio('');
      setImagenPreview(null);
    }, 2000);
  };
  
  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-50">
      <div className="bg-white p-6 rounded-lg shadow-md w-full max-w-md">
        <h1 className="text-2xl font-semibold mb-6 text-center">Publicar Producto</h1>
        {success && (
          <div className="mb-4 text-green-700 bg-green-100 border border-green-300 rounded-lg p-4">
            ¡Producto publicado con éxito!
          </div>
        )}
        <form onSubmit={handleSubmit} noValidate>
          {/* Campo Título */}
          <div className="mb-4">
            <label htmlFor="titulo" className="block mb-1 font-medium text-gray-700">
              Título del producto
            </label>
            <input 
              id="titulo"
              type="text"
              required
              placeholder="Ingresar título del producto"
              className="peer w-full border border-gray-300 rounded-md px-3 py-2 
                         placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 
                         invalid:border-red-500"
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
            <p className="mt-1 text-sm text-red-500 invisible peer-placeholder-shown:invisible peer-invalid:visible">
              * El título es obligatorio
            </p>
          </div>
          {/* Campo Descripción */}
          <div className="mb-4">
            <label htmlFor="descripcion" className="block mb-1 font-medium text-gray-700">
              Descripción detallada
            </label>
            <textarea
              id="descripcion"
              required
              placeholder="Describe el producto en detalle"
              className="peer w-full border border-gray-300 rounded-md px-3 py-2 
                         placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 
                         invalid:border-red-500"
              rows={4}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
            />
            <p className="mt-1 text-sm text-red-500 invisible peer-placeholder-shown:invisible peer-invalid:visible">
              * La descripción es obligatoria
            </p>
          </div>
          {/* Campo Categoría */}
          <div className="mb-4">
            <label htmlFor="categoria" className="block mb-1 font-medium text-gray-700">
              Categoría
            </label>
            <select
              id="categoria"
              className="w-full border border-gray-300 rounded-md px-3 py-2 
                         focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              <option value="Cuenta">Cuenta</option>
              <option value="Ítem">Ítem</option>
              <option value="Diseño">Diseño</option>
            </select>
          </div>
          {/* Campo Precio */}
          <div className="mb-4">
            <label htmlFor="precio" className="block mb-1 font-medium text-gray-700">
              Precio (USD)
            </label>
            <input 
              id="precio"
              type="number"
              required
              placeholder="0.00"
              className="peer w-full border border-gray-300 rounded-md px-3 py-2 
                         placeholder-gray-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500 
                         invalid:border-red-500"
              value={precio}
              onChange={(e) => setPrecio(e.target.value)}
            />
            <p className="mt-1 text-sm text-red-500 invisible peer-placeholder-shown:invisible peer-invalid:visible">
              * El precio es obligatorio
            </p>
          </div>
          {/* Campo Imagen */}
          <div className="mb-6">
            <label htmlFor="imagen" className="block mb-1 font-medium text-gray-700">
              Imagen del producto
            </label>
            <input 
              id="imagen"
              type="file"
              accept="image/*"
              className="w-full text-gray-700
                         file:mr-4 file:py-2 file:px-4
                         file:rounded file:border-0
                         file:text-sm file:font-semibold
                         file:bg-indigo-50 file:text-indigo-700
                         hover:file:bg-indigo-100"
              onChange={handleImageChange}
            />
            {/* Mostrar vista previa de la imagen seleccionada */}
            {imagenPreview && (
              <img src={imagenPreview} alt="Vista previa" className="mt-4 border rounded-md max-h-40 mx-auto" />
            )}
            {/* Mensaje de error si no hay imagen seleccionada */}
            {!imagenPreview && submitted && (
              <p className="mt-1 text-sm text-red-500">* Debes seleccionar una imagen</p>
            )}
          </div>
          {/* Botón Publicar */}
          <button 
            type="submit"
            disabled={loading}
            className={`w-full flex items-center justify-center bg-indigo-600 text-white font-medium 
                        py-2 px-4 rounded-md hover:bg-indigo-700 focus:outline-none focus:ring-2 focus:ring-indigo-500 
                        focus:ring-offset-2 ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {loading ? (
              <>
                <div className="h-5 w-5 border-b-2 border-white rounded-full animate-spin mr-2"></div>
                Publicando...
              </>
            ) : (
              "Publicar"
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
