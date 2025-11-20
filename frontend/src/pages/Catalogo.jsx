import React, { useEffect, useMemo, useState } from "react";
import apiClient, { listGames } from "../services/api";
import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext";

const CATEGORY_OPTIONS = [
  "Cuentas",
  "Ãtems",
  "DiseÃ±os",
  "Coaching",
  "Servicios Creativos",
];

const formatCurrency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const buildPlaceholderImage = (category) =>
  `https://source.unsplash.com/featured/400x300?${encodeURIComponent(
    `${category} gaming`
  )}`;

const Catalogo = () => {
  const {
    products,
    fetchProducts,
    isLoadingProducts,
    meta,
    productFilters,
  } = useShop();

  const [searchQuery, setSearchQuery] = useState(productFilters.search);
  const [selectedCategories, setSelectedCategories] = useState(
    productFilters.categories
  );
  const [minPrice, setMinPrice] = useState(productFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(productFilters.maxPrice);
  const [sortOption, setSortOption] = useState(productFilters.sort);
  const [games, setGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState(productFilters.game || "");

  useEffect(() => {
    fetchProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const loadGames = async () => {
      try {
        const { data } = await listGames();
        setGames(Array.isArray(data) ? data : []);
      } catch {
        setGames([]);
      }
    };
    loadGames();
  }, []);

  useEffect(() => {
    setSearchQuery(productFilters.search);
    setSelectedCategories(productFilters.categories);
    setMinPrice(productFilters.minPrice);
    setMaxPrice(productFilters.maxPrice);
    setSortOption(productFilters.sort);
    setSelectedGame(productFilters.game || "");
  }, [productFilters]);

  const handleCategoryChange = (category) => {
    setSelectedCategories((prev) => {
      if (prev.includes(category)) {
        return prev.filter((item) => item !== category);
      }
      return [...prev, category];
    });
  };

  const handleApplyFilters = () => {
    fetchProducts({
      search: searchQuery.trim(),
      categories: selectedCategories,
      minPrice: minPrice || "",
      maxPrice: maxPrice || "",
      game: selectedGame || "",
      sort: sortOption,
      page: 1,
    });
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategories([]);
    setMinPrice("");
    setMaxPrice("");
    setSelectedGame("");
    setSortOption("newest");
    fetchProducts({
      search: "",
      categories: [],
      minPrice: "",
      maxPrice: "",
      sort: "newest",
      page: 1,
    });
  };

  const handlePageChange = (direction) => {
    if (direction === "prev" && meta.page > 1) {
      fetchProducts({ page: meta.page - 1 });
    }
    if (direction === "next" && meta.hasMore) {
      fetchProducts({ page: meta.page + 1 });
    }
  };

  const baseApi = useMemo(() => {
    try { return new URL(apiClient.defaults.baseURL).origin; } catch { return "http://localhost:3001"; }
  }, []);

  const productCards = useMemo(
    () =>
      products.map((product) => {
        let imageUrl = product.imageUrl || "";
        if (imageUrl && imageUrl.startsWith('/uploads')) {
          imageUrl = baseApi + imageUrl;
        }
        if (!imageUrl) imageUrl = buildPlaceholderImage(product.category);
        const publishedAt = product.createdAt ? new Date(product.createdAt) : null;
        const productName = product.name || product.title;
        const productDescription = product.description || product.summary || "";
        const vendorRatingValue =
          typeof product.vendorRating === "number"
            ? product.vendorRating
            : product.vendorRating != null
            ? Number(product.vendorRating)
            : null;
        const vendorRatingLabel =
          vendorRatingValue !== null && Number.isFinite(vendorRatingValue)
            ? vendorRatingValue.toFixed(1)
            : null;
        return (
          <div
            key={product.id}
            className="border rounded-lg bg-white shadow hover:shadow-lg transition p-4 flex flex-col"
          >
            <img
              src={imageUrl}
              alt={product.name}
              className="mb-3 w-full h-44 object-cover rounded"
              loading="lazy"
            />
            <h3 className="font-semibold text-lg mb-1 text-slate-900">
              {productName}
            </h3>
            <p className="text-slate-600 text-sm mb-2 line-clamp-3">
              {productDescription}
            </p>
            <p className="text-slate-900 font-bold text-base mb-2">
              {formatCurrency.format(Number(product.price || 0))}
            </p>
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
              {product.vendorId ? (
                <Link
                  to={`/perfil-publico/${product.vendorId}`}
                  className="text-indigo-600 hover:underline font-semibold"
                >
                  {product.vendorName || "Vendedor"}
                </Link>
              ) : (
                <span>{product.vendorName || "Vendedor"}</span>
              )}
              {vendorRatingLabel ? (
                <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                  ? {vendorRatingLabel}
                  <span className="text-[0.65rem] text-slate-400">
                    ({product.vendorRatingCount || 0})
                  </span>
                </span>
              ) : (
                <span className="text-slate-400">Sin calificaciones</span>
              )}
            </div>
            <p className="text-[0.7rem] text-slate-400 mb-2">
              {product.vendorTotalSales || 0} ventas completadas
            </p>
            {product.gameName && (
              <p className="text-xs text-slate-500 mb-1">Juego: {product.gameName}</p>
            )}
            <p className="text-xs uppercase tracking-wide text-indigo-600 font-semibold mb-2">
              {product.category || "General"}
            </p>
            <div className="text-xs text-slate-500 mb-3 space-y-1">
              <p>
                Publicado el {publishedAt ? publishedAt.toLocaleDateString("es-CL") : "--"}
              </p>
              {product.deliveryTimeHours ? (
                <p>Entrega estimada: {product.deliveryTimeHours} hrs</p>
              ) : null}
              {product.stock ? <p>Stock disponible: {product.stock}</p> : null}
            </div>
            <div className="mt-auto flex flex-col gap-2">
              <Link
                to={`/productos/${product.id}`}
                className="inline-flex items-center justify-center rounded bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-500"
              >
                Comprar / ver detalle
              </Link>
              <Link
                to={`/productos/${product.id}#preguntas`}
                className="inline-flex items-center justify-center rounded border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-slate-400"
              >
                Consultar vendedor
              </Link>
            </div>
          </div>
        );
      }),
    [products, baseApi]
  );

  return (
    <div className="min-h-screen bg-amber-50">
      <div className="bg-gradient-to-r from-indigo-600 to-purple-600">
        <div className="container mx-auto px-4 py-8 text-white flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex-1">
            <h1 className="text-2xl md:text-3xl font-semibold">Encuentra cuentas, Ã­tems y servicios digitales</h1>
            <p className="text-sm text-white/90 mt-1">Filtra por categorÃ­a, precio o busca ofertas verificadas por la comunidad.</p>
          </div>
          <div className="w-full md:w-1/3">
            <input
              type="text"
              placeholder="Buscar por tÃ­tulo o descripciÃ³n"
              className="w-full bg-white/95 text-slate-900 border border-white/40 rounded-lg px-4 py-2 focus:outline-none focus:ring-2 focus:ring-white/60 placeholder:text-slate-500"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8 flex flex-col lg:flex-row gap-8">
        <aside className="lg:w-72">
          <div className="bg-white p-5 rounded-xl shadow-sm border border-slate-200 space-y-6">            <section>
              <h2 className="font-semibold text-slate-800 mb-3">Juego</h2>
              <select
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={selectedGame}
                onChange={(event) => setSelectedGame(event.target.value)}
              >
                <option value="">Todos</option>
                {games.map((game) => (
                  <option key={game.id} value={game.slug}>
                    {game.name}
                  </option>
                ))}
              </select>
            </section>
            <section>
              <h2 className="font-semibold text-slate-800 mb-3">CategorÃ­as</h2>
              <div className="space-y-2">
                {CATEGORY_OPTIONS.map((category) => (
                  <label key={category} className="flex items-center space-x-3 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      className="h-4 w-4 text-indigo-600 border-slate-300 rounded"
                      checked={selectedCategories.includes(category)}
                      onChange={() => handleCategoryChange(category)}
                    />
                    <span>{category}</span>
                  </label>
                ))}
              </div>
            </section>

            <section>
              <h2 className="font-semibold text-slate-800 mb-3">Precio en CLP</h2>
              <div className="flex items-center gap-3">
                <input
                  type="number"
                  min="0"
                  placeholder="MÃ­nimo"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={minPrice}
                  onChange={(event) => setMinPrice(event.target.value)}
                />
                <span className="text-slate-400">-</span>
                <input
                  type="number"
                  min="0"
                  placeholder="MÃ¡ximo"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                />
              </div>
            </section>

            <section>
              <h2 className="font-semibold text-slate-800 mb-3">Ordenar por</h2>
              <select
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={sortOption}
                onChange={(event) => setSortOption(event.target.value)}
              >
                <option value="newest">Novedades</option>
                <option value="price_asc">Precio: menor a mayor</option>
                <option value="price_desc">Precio: mayor a menor</option>
                <option value="name">Nombre</option>
              </select>
            </section>

            <div className="flex flex-col gap-2">
              <button
                type="button"
                className="w-full bg-indigo-600 text-white py-2 rounded-lg hover:bg-indigo-700 transition"
                onClick={handleApplyFilters}
              >
                Aplicar filtros
              </button>
              <button
                type="button"
                className="w-full bg-slate-100 text-slate-700 py-2 rounded-lg hover:bg-slate-200 transition"
                onClick={handleResetFilters}
              >
                Limpiar
              </button>
            </div>
          </div>
        </aside>

        <main className="flex-1 space-y-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <p className="text-sm text-slate-600">
              {meta.totalItems} resultados â€¢ PÃ¡gina {meta.page} de {meta.totalPages}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 disabled:opacity-50"
                onClick={() => handlePageChange("prev")}
                disabled={isLoadingProducts || meta.page === 1}
              >
                Anterior
              </button>
              <button
                type="button"
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 disabled:opacity-50"
                onClick={() => handlePageChange("next")}
                disabled={isLoadingProducts || !meta.hasMore}
              >
                Siguiente
              </button>
            </div>
          </div>

          {isLoadingProducts ? (
            <div className="flex justify-center py-16">
              <div className="h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : productCards.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {productCards}
            </div>
          ) : (
            <div className="bg-white border border-dashed border-slate-300 rounded-xl p-12 text-center text-slate-500">
              No encontramos resultados con los filtros seleccionados. Ajusta tu bÃºsqueda e intÃ©ntalo nuevamente.
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default Catalogo;


