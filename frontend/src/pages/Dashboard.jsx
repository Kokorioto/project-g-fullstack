import { useAuth } from '../context/AuthContext';
import { useShop } from '../context/ShopContext';
import React from 'react';

export default function Dashboard() {
  const { user } = useAuth();
  const { products, removeProduct } = useShop();

  // Filtra los productos publicados por este usuario
  const myProducts = products.filter(p => user && p.vendedorId === user.id);

  const handleEdit = (id) => {
    alert('Funcionalidad de editar no implementada.');
  };

  const handleDelete = (id) => {
    if (window.confirm('¿Eliminar este producto?')) {
      removeProduct(id);
    }
  };

  return (
    <div className="max-w-lg mx-auto p-4">
      <h2 className="text-xl font-bold mb-4">Mis Publicaciones</h2>
      {myProducts.length === 0 ? (
        <p className="text-gray-600">No has publicado ningún producto.</p>
      ) : (
        <div className="space-y-4">
          {myProducts.map(prod => (
            <div key={prod.id} className="border rounded p-3 flex justify-between items-center">
              <div>
                <h3 className="font-medium">{prod.nombre}</h3>
                <p className="text-sm text-gray-600">${prod.precio}</p>
              </div>
              <div className="space-x-2">
                <button onClick={() => handleEdit(prod.id)} className="px-3 py-1 text-sm bg-gray-200 rounded hover:bg-gray-300">
                  Editar
                </button>
                <button onClick={() => handleDelete(prod.id)} className="px-3 py-1 text-sm bg-red-600 text-white rounded hover:bg-red-700">
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
