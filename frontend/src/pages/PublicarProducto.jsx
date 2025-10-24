import { useState } from 'react';
import { useShop } from '../context/ShopContext';
import { useAuth } from '../context/AuthContext';
import Alert from '../components/Alert';
import React from 'react';

export default function PublicarProducto() {
  const { addProduct } = useShop();
  const { user } = useAuth();
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    // Validación básica
    if (!nombre.trim() || nombre.trim().length < 3 || !precio || Number(precio) < 1) {
      setError('Por favor completa todos los campos correctamente.');
      return;
    }
    // Crea el nuevo producto
    const nuevoProducto = {
      nombre: nombre.trim(),
      precio: Number(precio),
      calificacion: 0,
      imagen: 'https://via.placeholder.com/200?text=Producto+Nuevo',
      vendedorId: user ? user.id : null
    };
    addProduct(nuevoProducto);
    setSuccess('Producto publicado exitosamente.');
    // Limpia los campos del formulario
    setNombre('');
    setPrecio('');
  };

  return (
    <div className="max-w-md mx-auto p-4">
      {error && <Alert type="error" message={error} />}
      {success && <Alert type="success" message={success} />}
      <form onSubmit={handleSubmit} noValidate>
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1" htmlFor="nombre">Nombre del Producto</label>
          <input 
            id="nombre"
            type="text"
            placeholder="Nombre"
            required 
            minLength={3}
            className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
          />
          <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
            Ingrese un nombre válido (al menos 3 caracteres).
          </p>
        </div>
        <div className="mb-4">
          <label className="block text-sm font-medium mb-1" htmlFor="precio">Precio</label>
          <input 
            id="precio"
            type="number"
            placeholder="0"
            required 
            min={1}
            className="peer w-full border rounded px-3 py-2 focus:ring-2 focus:ring-blue-500 focus:border-transparent invalid:border-red-500"
            value={precio}
            onChange={(e) => setPrecio(e.target.value)}
          />
          <p className="mt-1 text-xs text-red-600 invisible peer-invalid:visible peer-placeholder-shown:invisible">
            Ingrese un precio válido (mayor a 0).
          </p>
        </div>
        <button 
          type="submit"
          className="w-full bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700"
        >
          Publicar
        </button>
      </form>
    </div>
  );
}
