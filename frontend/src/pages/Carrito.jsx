import { useState } from 'react';
import { useShop } from '../context/ShopContext';
import Alert from '../components/Alert';
import React from 'react';

export default function Carrito() {
  const { cartItems, removeFromCart, clearCart } = useShop();
  const [success, setSuccess] = useState('');
  const total = cartItems.reduce((sum, item) => sum + Number(item.price || 0), 0);
  const hasItems = cartItems.length > 0;

  const handleRemove = (id) => {
    removeFromCart(id);
  };

  const handlePurchase = () => {
    // Simula la compra de los productos en el carrito
    clearCart();
    setSuccess('¡Compra realizada con éxito!');
  };

  return (
    <div className="max-w-lg mx-auto p-4">
      <h2 className="text-xl font-bold mb-4">Carrito de Compras</h2>
      {success && <Alert type="success" message={success} />}
      {hasItems ? (
        <>
          <ul className="mb-4">
            {cartItems.map((item) => (
              <li key={item.id} className="flex justify-between items-center border-b py-2">
                <span>{item.name}</span>
                <div>
                  <span className="mr-4 font-medium">${Number(item.price || 0).toLocaleString('es-CL')}</span>
                  <button onClick={() => handleRemove(item.id)} className="text-red-600 hover:underline text-sm">
                    Quitar
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <div className="text-right font-semibold mb-4">
            Total: ${total.toLocaleString('es-CL')}
          </div>
          <button onClick={handlePurchase} className="w-full bg-green-600 text-white px-4 py-2 rounded hover:bg-green-700">
            Finalizar Compra
          </button>
        </>
      ) : (
        <p className="text-gray-600">Tu carrito está vacío.</p>
      )}
    </div>
  );
}
