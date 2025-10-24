import { useState } from 'react';
import { useShop } from '../context/ShopContext';
import Alert from '../components/Alert';
import React from 'react';

export default function Catalogo() {
  const { products, addToCart } = useShop();
  const [message, setMessage] = useState('');

  const handleAddToCart = (product) => {
    addToCart(product);
    setMessage(`"${product.nombre}" agregado al carrito.`);
    // Oculta el mensaje después de 3 segundos
    setTimeout(() => {
      setMessage('');
    }, 3000);
  };

  const handleBuyNow = (product) => {
    // Simula una compra inmediata
    alert(`Compra simulada para "${product.nombre}"`);
  };

  return (
    <div className="max-w-5xl mx-auto p-4">
      {message && <Alert type="success" message={message} />}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
        {products.map(product => (
          <div key={product.id} className="bg-white border rounded shadow p-4 flex flex-col">
            <img src={product.imagen} alt={product.nombre} className="h-40 w-full object-cover mb-3" />
            <h3 className="font-medium text-lg">{product.nombre}</h3>
            <p className="text-gray-700 mb-2">${product.precio}</p>
            <div className="flex items-center mb-3">
              {[1,2,3,4,5].map(n => (
                <span key={n} className={n <= product.calificacion ? 'text-yellow-500' : 'text-gray-300'}>
                  {n <= product.calificacion ? '★' : '☆'}
                </span>
              ))}
            </div>
            <div className="mt-auto flex space-x-2">
              <button onClick={() => handleBuyNow(product)} className="bg-blue-600 text-white px-3 py-2 rounded hover:bg-blue-700">
                Comprar
              </button>
              <button onClick={() => handleAddToCart(product)} className="bg-gray-300 px-3 py-2 rounded hover:bg-gray-400">
                Agregar al Carrito
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
