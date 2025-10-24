import { createContext, useContext, useState } from 'react';
import React from 'react';

const ShopContext = createContext(null);

export function ShopProvider({ children }) {
  // Productos de ejemplo iniciales
  const [products, setProducts] = useState([
    {
      id: 1,
      nombre: 'Producto 1',
      precio: 100,
      calificacion: 4,
      imagen: 'https://via.placeholder.com/200?text=Producto+1',
      vendedorId: 2
    },
    {
      id: 2,
      nombre: 'Producto 2',
      precio: 200,
      calificacion: 5,
      imagen: 'https://via.placeholder.com/200?text=Producto+2',
      vendedorId: 2
    },
    {
      id: 3,
      nombre: 'Producto 3',
      precio: 150,
      calificacion: 3,
      imagen: 'https://via.placeholder.com/200?text=Producto+3',
      vendedorId: 3
    }
  ]);

  const [cartItems, setCartItems] = useState([]);

  const addProduct = (prod) => {
    // Asigna un nuevo ID incremental al producto
    const newId = products.length ? products[products.length - 1].id + 1 : 1;
    const newProduct = { ...prod, id: newId };
    setProducts([...products, newProduct]);
  };

  const removeProduct = (id) => {
    setProducts(products.filter((p) => p.id !== id));
    // Remueve también del carrito si estaba agregado
    setCartItems(cartItems.filter((item) => item.id !== id));
  };

  const addToCart = (product) => {
    setCartItems([...cartItems, product]);
  };

  const removeFromCart = (id) => {
    setCartItems(cartItems.filter((item) => item.id !== id));
  };

  const clearCart = () => {
    setCartItems([]);
  };

  return (
    <ShopContext.Provider value={{ products, cartItems, addProduct, removeProduct, addToCart, removeFromCart, clearCart }}>
      {children}
    </ShopContext.Provider>
  );
}

export function useShop() {
  return useContext(ShopContext);
}
