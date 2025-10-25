import React, { useState } from 'react';
import { Link } from "react-router-dom";

const Catalogo = () => {
  // Estado: lista de productos simulados y controles de filtro/ordenamiento

  const [products] = useState([
    {
      id: 1,
      title: "Cuenta Valorant lvl 30",
      description: "Cuenta nivel max llegar y rankear",
      price: 9000,
      rating: 5,
      seller: "Usuario123",
      category: "Cuentas",
      image: "https://via.placeholder.com/300x200.png?text=Cuenta"
    },
    {
      id: 2,
      title: "Diseño Logo Gamer",
      description: "Logo original en alta resolución para equipo eSports",
      price: 5000,
      rating: 4,
      seller: "DesignerPro",
      category: "Diseños",
      image: "https://via.placeholder.com/300x200.png?text=Dise%C3%B1o"
    },
    {
      id: 3,
      title: "Espada Épica MMO",
      description: "Ítem virtual: espada rara con poder especial",
      price: 29999,
      rating: 5,
      seller: "GameStore",
      category: "Ítems",
      image: "https://via.placeholder.com/300x200.png?text=%C3%8Dtem"
    },
    {
      id: 4,
      title: "Cuenta Steam 100juegos ",
      description: "Cuenta con 100 juegos random",
      price: 50000,
      rating: 4,
      seller: "PowerSeller",
      category: "Cuentas",
      image: "https://via.placeholder.com/300x200.png?text=Cuenta"
    },
    {
      id: 5,
      title: "Diseño Banner Twitch",
      description: "Banner personalizado para canal de streaming",
      price: 10000,
      rating: 4,
      seller: "DesignerPro",
      category: "Diseños",
      image: "https://via.placeholder.com/300x200.png?text=Dise%C3%B1o"
    }
    // ... (se podrían agregar más productos de ejemplo)
  ]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [sortOption, setSortOption] = useState("price-asc"); // opcion de ordenamiento por defecto

  // Manejadores de eventos para filtros
  const handleCategoryChange = (category) => {
    setSelectedCategories(prev => {
      // Si la categoría ya está, la removemos; si no, la agregamos
      if (prev.includes(category)) {
        return prev.filter(cat => cat !== category);
      } else {
        return [...prev, category];
      }
    });
  };

  const handleMinPriceChange = (e) => {
    const value = e.target.value;
    setMinPrice(value === "" ? "" : Number(value));
  };

  const handleMaxPriceChange = (e) => {
    const value = e.target.value;
    setMaxPrice(value === "" ? "" : Number(value));
  };

  // Filtrado de productos basado en searchQuery, categorías y precio
  let filteredProducts = products.filter(product => {
    // Filtro por búsqueda (nombre o descripción)
    const query = searchQuery.toLowerCase().trim();
    if (query !== "") {
      const matchesName = product.title.toLowerCase().includes(query);
      const matchesDesc = product.description.toLowerCase().includes(query);
      if (!matchesName && !matchesDesc) {
        return false;
      }
    }
    // Filtro por categoría (si hay categorías seleccionadas)
    if (selectedCategories.length > 0 && !selectedCategories.includes(product.category)) {
      return false;
    }
    // Filtro por precio mínimo y máximo
    if (minPrice !== "" && product.price < minPrice) {
      return false;
    }
    if (maxPrice !== "" && product.price > maxPrice) {
      return false;
    }
    return true;
  });

  // Ordenamiento de la lista filtrada
  if (sortOption === "price-asc") {
    filteredProducts.sort((a, b) => a.price - b.price);
  } else if (sortOption === "price-desc") {
    filteredProducts.sort((a, b) => b.price - a.price);
  } else if (sortOption === "rating") {
    filteredProducts.sort((a, b) => b.rating - a.rating);
  }

  return (
    <div className="min-h-screen bg-white">
      {/* Barra de búsqueda */}
      <div className="container mx-auto px-4 py-6">
        <input
          type="text"
          placeholder="Buscar por nombre o descripción..."
          className="w-full md:w-1/2 border border-gray-300 rounded-lg px-4 py-2"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
        />
      </div>

      {/* Contenido principal con filtros y listado */}
      <div className="container mx-auto px-4 pb-8 flex flex-col md:flex-row">
        {/* Barra lateral de filtros */}
        <aside className="md:w-64 md:mr-8 mb-6 md:mb-0">
          <div className="bg-gray-50 p-4 rounded-lg border border-gray-200">
            {/* Filtro por categoría */}
            <h3 className="font-semibold mb-2">Categoría</h3>
            <div className="flex flex-col text-sm mb-4">
              {["Cuentas", "Ítems", "Diseños"].map(cat => (
                <label key={cat} className="inline-flex items-center mb-1">
                  <input
                    type="checkbox"
                    className="form-checkbox h-4 w-4 text-blue-600"
                    checked={selectedCategories.includes(cat)}
                    onChange={() => handleCategoryChange(cat)}
                  />
                  <span className="ml-2">{cat}</span>
                </label>
              ))}
            </div>
            {/* Filtro por precio */}
            <h3 className="font-semibold mb-2">Precio</h3>
            <div className="flex items-center text-sm mb-4 space-x-2">
              <input
                type="number"
                min="0"
                placeholder="Mínimo"
                className="w-24 border border-gray-300 rounded px-2 py-1"
                value={minPrice}
                onChange={handleMinPriceChange}
              />
              <span>a</span>
              <input
                type="number"
                min="0"
                placeholder="Máximo"
                className="w-24 border border-gray-300 rounded px-2 py-1"
                value={maxPrice}
                onChange={handleMaxPriceChange}
              />
            </div>
            {/* (Opcional: se podrían agregar más filtros, e.g., por rating) */}
          </div>
        </aside>

        {/* Sección de lista de productos */}
        <main className="flex-1">
          {/* Menú de ordenamiento */}
          <div className="flex justify-end mb-4">
            <select
              className="border border-gray-300 rounded-lg px-3 py-1 text-sm"
              value={sortOption}
              onChange={(e) => setSortOption(e.target.value)}
            >
              <option value="price-asc">Precio: Menor a Mayor</option>
              <option value="price-desc">Precio: Mayor a Menor</option>
              <option value="rating">Mejor Calificación</option>
            </select>
          </div>

          {/* Grid de productos o mensaje de no resultados */}
          {filteredProducts.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
              {filteredProducts.map(product => (
                <div key={product.id} className="border rounded-lg bg-white shadow hover:shadow-md transition p-4 flex flex-col">
                  {/* Imagen del producto */}
                  <img
                    src={product.image}
                    alt={product.title}
                    className="mb-3 w-full h-40 object-cover rounded"
                  />
                  {/* Título */}
                  <h3 className="font-semibold text-lg mb-1">{product.title}</h3>
                  {/* Descripción */}
                  <p className="text-gray-700 text-sm mb-2">{product.description}</p>
                  {/* Precio */}
                  <p className="text-gray-900 font-bold text-base mb-2">${product.price}</p>
                  {/* Rating (estrellas) */}
                  <div className="flex items-center mb-2">
                    {/* Mostrar 5 estrellas, con relleno según rating */}
                    {[...Array(5)].map((_, index) => {
                      const filled = index < Math.round(product.rating);
                      return (
                        <svg
                          key={index}
                          className={`w-5 h-5 ${filled ? 'text-yellow-400' : 'text-gray-300'}`}
                          fill="currentColor"
                          viewBox="0 0 20 20"
                        >
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                      );
                    })}
                    <span className="text-sm text-gray-600 ml-2">{product.rating}/5</span>
                  </div>
                  {/* Vendedor */}
                  <p className="text-gray-500 text-sm mb-3">Vendedor: {product.seller}</p>
                  {/* Botones de acción */}
                  <div className="mt-auto flex space-x-2">
                    <button
                      className="bg-blue-500 text-white text-sm px-3 py-1 rounded hover:bg-blue-600"
                      onClick={() => alert("Producto agregado al carrito")}
                    >
                      Agregar al carrito
                    </button>
                    <button
                      className="bg-gray-200 text-gray-800 text-sm px-3 py-1 rounded hover:bg-gray-300"
                      onClick={() => alert("Mostrando detalles del producto")}
                    >
                      Ver detalles
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-600 text-center py-8">No se encontraron productos.</p>
          )}
        </main>
      </div>
    </div>
  );
};

export default Catalogo;
