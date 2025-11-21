import React, { useEffect, useMemo, useState } from "react";
import apiClient, { listAuctions, listGames } from "../services/api";
import { Link } from "react-router-dom";
import { useShop } from "../context/ShopContext";

const CATEGORY_OPTIONS = ["Cuentas", "Ítems", "Diseños", "Coaching", "Servicios Creativos"];

const formatCurrency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const buildPlaceholderImage = (category) =>
  `https://source.unsplash.com/featured/400x300?${encodeURIComponent(`${category} gaming`)}`;

const getAuctionPreview = (auction) => {
  const fromApi = auction.preview_image || auction.previewImage;
  if (fromApi) return fromApi;
  if (typeof window !== "undefined" && auction.id) {
    const stored = window.localStorage.getItem(`auction-preview-${auction.id}`);
    if (stored) return stored;
  }
  const keywords =
    auction.stream_mode === "camera" || auction.streamMode === "camera"
      ? "camera streaming"
      : "screen share gaming";
  return buildPlaceholderImage(keywords);
};

export default function Catalogo() {
  const { products, fetchProducts, isLoadingProducts, meta, productFilters } = useShop();
  const [searchQuery, setSearchQuery] = useState(productFilters.search);
  const [selectedCategories, setSelectedCategories] = useState(productFilters.categories);
  const [minPrice, setMinPrice] = useState(productFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(productFilters.maxPrice);
  const [sortOption, setSortOption] = useState(productFilters.sort);
  const [games, setGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState(productFilters.game || "");
  const [liveAuctions, setLiveAuctions] = useState([]);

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
    const loadAuctions = async () => {
      try {
        const { data } = await listAuctions();
        setLiveAuctions(Array.isArray(data) ? data : []);
      } catch {
        setLiveAuctions([]);
      }
    };
    loadAuctions();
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
    setSelectedCategories((prev) => (prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]));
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
    if (direction === "prev" && meta.page > 1) fetchProducts({ page: meta.page - 1 });
    if (direction === "next" && meta.hasMore) fetchProducts({ page: meta.page + 1 });
  };

  const baseApi = useMemo(() => {
    try {
      return new URL(apiClient.defaults.baseURL).origin;
    } catch {
      return "http://localhost:3001";
    }
  }, []);

  const normalizedGames = useMemo(
    () =>
      games.map((game) => {
        if (typeof game === "string") return { id: game, slug: game, name: game };
        return {
          id: game.id || game.slug || game.name,
          slug: game.slug || game.name || game.id,
          name: game.name || game.slug || game.id,
        };
      }),
    [games]
  );

  const formatTimeLeft = (endsAt) => {
    if (!endsAt) return "En vivo";
    const diff = new Date(endsAt).getTime() - Date.now();
    if (diff <= 0) return "Cerrando...";
    const mins = Math.round(diff / 60000);
    if (mins < 60) return `${mins} min restantes`;
    const hours = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hours}h ${rem}m restantes`;
  };

  const auctionCard = (auction) => {
    const thumb = getAuctionPreview(auction);
    return (
      <Link
        to="/subasta"
        key={auction.id}
        className="flex-shrink-0 w-64 rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-md transition overflow-hidden"
      >
        <div className="relative">
          <img src={thumb} alt={auction.host_name || "Subasta en vivo"} className="h-40 w-full object-cover" />
          <span className="absolute top-2 left-2 rounded-full bg-emerald-500 text-white text-[11px] font-semibold px-3 py-1">
            LIVE · {auction.viewer_count ?? auction.viewerCount ?? 0}
          </span>
        </div>
        <div className="p-4 space-y-1">
          <p className="text-xs uppercase tracking-wide text-indigo-600 font-semibold">Subasta en vivo</p>
          <h3 className="text-base font-semibold text-slate-900">
            {(auction.host_name || auction.host || "Anfitrión")} ·{" "}
            {formatCurrency.format(Number(auction.current_bid ?? auction.currentBid ?? auction.start_amount ?? 0))}
          </h3>
          <p className="text-xs text-slate-500">{formatTimeLeft(auction.ends_at || auction.endsAt)}</p>
          <p className="text-xs text-slate-500">
            Incremento: {formatCurrency.format(Number(auction.increment ?? 0))}
          </p>
        </div>
      </Link>
    );
  };

  const productCards = useMemo(
    () =>
      products.map((product) => {
        let imageUrl = product.imageUrl || "";
        if (imageUrl && imageUrl.startsWith("/uploads")) {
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
              alt={productName}
              className="mb-3 w-full h-44 object-cover rounded"
              loading="lazy"
            />
            <h3 className="font-semibold text-lg mb-1 text-slate-900">{productName}</h3>
            <p className="text-slate-600 text-sm mb-2 line-clamp-3">{productDescription}</p>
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
                  ★ {vendorRatingLabel}
                  <span className="text-[0.65rem] text-slate-400">({product.vendorRatingCount || 0})</span>
                </span>
              ) : (
                <span className="text-slate-400">Sin calificaciones</span>
              )}
            </div>
            <p className="text-[0.7rem] text-slate-400 mb-2">{product.vendorTotalSales || 0} ventas completadas</p>
            {product.gameName && <p className="text-xs text-slate-500 mb-1">Juego: {product.gameName}</p>}
            <p className="text-xs uppercase tracking-wide text-indigo-600 font-semibold mb-2">
              {product.category || "General"}
            </p>
            <div className="text-xs text-slate-500 mb-3 space-y-1">
              <p>Publicado el {publishedAt ? publishedAt.toLocaleDateString("es-CL") : "--"}</p>
              {product.deliveryTimeHours ? <p>Entrega estimada: {product.deliveryTimeHours} hrs</p> : null}
              {product.stock ? <p>Stock disponible: {product.stock}</p> : <p className="text-rose-500">Sin stock</p>}
            </div>
            <div className="mt-auto flex gap-2">
              <Link
                to={`/productos/${product.id}`}
                className="flex-1 bg-indigo-600 text-white text-sm font-semibold text-center rounded-lg px-3 py-2 hover:bg-indigo-700"
              >
                Comprar / ver detalle
              </Link>
              <Link
                to={`/perfil-publico/${product.vendorId || ""}`}
                className="flex-1 bg-white border text-sm font-semibold text-slate-700 text-center rounded-lg px-3 py-2 hover:bg-slate-50"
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
    <div className="max-w-6xl mx-auto px-4 py-10 space-y-6">
      <header className="bg-gradient-to-r from-indigo-500 to-purple-500 text-white rounded-3xl p-6 shadow">
        <h1 className="text-2xl font-semibold mb-2">Encuentra cuentas, ítems y servicios digitales</h1>
        <p className="text-sm text-white/80">
          Filtra por categoría, precio o busca ofertas verificadas por la comunidad.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
        <aside className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-4">
            <h2 className="text-xl font-semibold text-slate-900">Filtros</h2>
            <section>
              <h2 className="font-semibold text-slate-800 mb-3">Juego</h2>
              <select
                className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                value={selectedGame}
                onChange={(event) => setSelectedGame(event.target.value)}
              >
                <option value="">Todos</option>
                {normalizedGames.map((game) => {
                  const value = game.slug || game.name || game.id;
                  return (
                    <option key={value} value={value}>
                      {game.name}
                    </option>
                  );
                })}
              </select>
            </section>

            <section>
              <h2 className="font-semibold text-slate-800 mb-3">Categorías</h2>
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
                  placeholder="Mínimo"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={minPrice}
                  onChange={(event) => setMinPrice(event.target.value)}
                  autoComplete="off"
                />
                <span className="text-slate-400">-</span>
                <input
                  type="number"
                  min="0"
                  placeholder="Máximo"
                  className="w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  value={maxPrice}
                  onChange={(event) => setMaxPrice(event.target.value)}
                  autoComplete="off"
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
          {liveAuctions.length > 0 && (
            <section className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-xs font-semibold text-emerald-600 uppercase tracking-wide">Live ahora</p>
                  <h2 className="text-xl font-semibold text-slate-900">Subastas en curso</h2>
                  <p className="text-sm text-slate-500">Participa o mira las salas activas.</p>
                </div>
                <Link to="/subasta" className="text-sm font-semibold text-indigo-600 hover:text-indigo-500">
                  Ver todas
                </Link>
              </div>
              <div className="flex gap-4 overflow-x-auto pb-2">
                {liveAuctions.map((auction, idx) => (
                  <React.Fragment key={auction.id || idx}>{auctionCard(auction)}</React.Fragment>
                ))}
              </div>
            </section>
          )}

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <p className="text-sm text-slate-600">
              {meta.totalItems} resultados · Página {meta.page} de {meta.totalPages}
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
              No encontramos resultados con los filtros seleccionados. Ajusta tu búsqueda e inténtalo nuevamente.
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
