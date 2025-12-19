import React, { useEffect, useMemo, useState } from "react";
import apiClient, { getUsersPresence, listAuctions, listGames } from "../services/api";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import Button from "../components/ui/Button";
import Card, { CardBody, CardTitle } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import PriceBreakdownPreview from "../components/PriceBreakdownPreview";
import UserStatusBadge from "../components/UserStatusBadge";

const CATEGORY_OPTIONS = ["Cuentas", "Ítems", "Diseños", "Coaching", "Servicios Creativos"];

const formatCurrency = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

const buildPlaceholderImage = (category) =>
  `https://source.unsplash.com/featured/400x300?${encodeURIComponent(`${category} gaming`)} `;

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
  const { isAuthenticated } = useAuth();
  const { products, fetchProducts, isLoadingProducts, meta, productFilters } = useShop();
  const [searchQuery, setSearchQuery] = useState(productFilters.search);
  const [selectedCategories, setSelectedCategories] = useState(productFilters.categories);
  const [minPrice, setMinPrice] = useState(productFilters.minPrice);
  const [maxPrice, setMaxPrice] = useState(productFilters.maxPrice);
  const [sortOption, setSortOption] = useState(productFilters.sort);
  const [games, setGames] = useState([]);
  const [selectedGame, setSelectedGame] = useState(productFilters.game || "");
  const [liveAuctions, setLiveAuctions] = useState([]);
  const [presenceMap, setPresenceMap] = useState({});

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
    if (!isAuthenticated) {
      setLiveAuctions([]);
      return;
    }
    const loadAuctions = async () => {
      try {
        const { data } = await listAuctions();
        setLiveAuctions(Array.isArray(data) ? data : []);
      } catch {
        setLiveAuctions([]);
      }
    };
    loadAuctions();
  }, [isAuthenticated]);

  useEffect(() => {
    setSearchQuery(productFilters.search);
    setSelectedCategories(productFilters.categories);
    setMinPrice(productFilters.minPrice);
    setMaxPrice(productFilters.maxPrice);
    setSortOption(productFilters.sort);
    setSelectedGame(productFilters.game || "");
  }, [productFilters]);

  useEffect(() => {
    const uniqueIds = Array.from(
      new Set(
        (products || [])
          .map((p) => p.vendorId || p.vendor_id || p.sellerId || p.seller_id)
          .filter(Boolean)
      )
    );
    if (uniqueIds.length === 0) {
      setPresenceMap({});
      return;
    }
    let cancelled = false;
    const loadPresence = async () => {
      try {
        const { data } = await getUsersPresence(uniqueIds);
        if (cancelled) return;
        const map = {};
        (data || []).forEach((item) => {
          if (!item?.userId) return;
          map[String(item.userId)] = item;
        });
        setPresenceMap(map);
      } catch {
        if (!cancelled) setPresenceMap({});
      }
    };
    loadPresence();
    const timer = setInterval(loadPresence, 60_000); // revalida cada minuto sin saturar la API
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [products]);

  const handleCategoryChange = (category) => {
    setSelectedCategories((prev) =>
      prev.includes(category) ? prev.filter((c) => c !== category) : [...prev, category]
    );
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
          <span className="absolute top-2 left-2 rounded-full bg-emerald-500 px-3 py-1 text-[11px] font-semibold text-white shadow">
            LIVE • {auction.viewer_count ?? auction.viewerCount ?? 0}
          </span>
        </div>
        <div className="space-y-1 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-indigo-600">Subasta en vivo</p>
          {auction.title && <p className="text-sm font-semibold text-slate-900 line-clamp-2">{auction.title}</p>}
          <h3 className="text-base font-semibold text-slate-900">
            {(auction.host_name || auction.host || "Anfitrion")} -{" "}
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
        if (!imageUrl) imageUrl = buildPlaceholderImage(product.category || "gaming");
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
        const sellerName =
          product.vendorName || product.vendor_name || product.sellerName || product.seller_name || "Vendedor";
        const sellerId = product.vendorId || product.vendor_id || product.sellerId || product.seller_id || "";
        const sellerPresence = sellerId ? presenceMap[String(sellerId)] : null;
        const fee = product.fee_breakdown || null;
        const baseAmount = fee?.base_amount ?? Number(product.price || 0);

        return (
          <Card key={product.id} className="flex h-full flex-col shadow-sm">
            <div className="relative">
              <img src={imageUrl} alt={productName} className="h-44 w-full rounded-t-2xl object-cover" loading="lazy" />
              {vendorRatingLabel ? (
                <span className="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-amber-700 shadow">
                  ⭐ {vendorRatingLabel}
                </span>
              ) : (
                <span className="absolute top-3 right-3 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-slate-500 shadow">
                  Sin rating
                </span>
              )}
            </div>
            <CardBody className="flex flex-1 flex-col gap-3">
              <div className="space-y-1">
                <p className="text-[11px] uppercase font-semibold tracking-wide text-indigo-600">
                  {product.category || "General"}
                </p>
                <h3 className="text-lg font-semibold leading-snug text-slate-900 line-clamp-2">{productName}</h3>
                {product.gameName && <p className="text-xs text-slate-500">Juego: {product.gameName}</p>}
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span>
                    Vendedor:{" "}
                    {sellerId ? (
                      <Link to={`/perfil-publico/${sellerId}`} className="font-semibold text-indigo-600 hover:underline">
                        {sellerName}
                      </Link>
                    ) : (
                      sellerName
                    )}
                  </span>
                  {sellerId && (
                    <UserStatusBadge userId={sellerId} presence={sellerPresence} polling={false} />
                  )}
                </div>
              </div>

              <p className="text-sm text-slate-600 line-clamp-3">{productDescription}</p>

              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-500">Precio catálogo</p>
                  <p className="text-xl font-bold text-slate-900">{formatCurrency.format(baseAmount)}</p>
                </div>
                <p className="text-[11px] text-slate-500">
                  Publicado el {publishedAt ? publishedAt.toLocaleDateString("es-CL") : "--"}
                </p>
              </div>

              <PriceBreakdownPreview priceBase={baseAmount} />

              <div className="space-y-1 text-[11px] text-slate-500">
                <p>{product.deliveryTimeHours ? `Entrega estimada: ${product.deliveryTimeHours} hrs` : ""}</p>
                <p>{product.stock ? `Stock disponible: ${product.stock}` : "Sin stock"}</p>
                <p>{product.vendorTotalSales || 0} ventas completadas</p>
              </div>

              <div className="mt-auto flex gap-2 pt-2">
                <Link to={`/productos/${product.id}`} className="flex-1">
                  <Button className="w-full">Comprar / ver detalle</Button>
                </Link>
                <Link to={`/productos/${product.id}?consultar=1`} className="flex-1">
                  <Button variant="secondary" className="w-full">
                    Consultar vendedor
                  </Button>
                </Link>
              </div>
            </CardBody>
          </Card>
        );
      }),
    [products, baseApi, presenceMap]
  );

  return (
    <div className="space-y-8">
      <Card className="bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-lg">
        <CardBody className="space-y-2">
          <h1 className="text-3xl font-bold">Encuentra cuentas, ítems y servicios digitales</h1>
          <p className="text-sm text-white/80">
            Filtra por categoría, precio o busca ofertas verificadas por la comunidad.
          </p>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[320px_1fr]">
        <aside className="space-y-6">
          <Card className="shadow-sm">
            <CardBody className="space-y-4">
              <CardTitle>Filtros</CardTitle>

              <section className="space-y-2">
                <h2 className="font-semibold text-slate-800">Búsqueda</h2>
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Busca por título o juego"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </section>

              <section className="space-y-2">
                <h2 className="font-semibold text-slate-800">Juego</h2>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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

              <section className="space-y-2">
                <h2 className="font-semibold text-slate-800">Categorías</h2>
                <div className="space-y-2">
                  {CATEGORY_OPTIONS.map((category) => (
                    <label key={category} className="flex items-center space-x-3 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                        checked={selectedCategories.includes(category)}
                        onChange={() => handleCategoryChange(category)}
                      />
                      <span>{category}</span>
                    </label>
                  ))}
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="font-semibold text-slate-800">Precio en CLP</h2>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="0"
                    placeholder="Mínimo"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={minPrice}
                    onChange={(event) => setMinPrice(event.target.value)}
                    autoComplete="off"
                  />
                  <span className="text-slate-400">-</span>
                  <input
                    type="number"
                    min="0"
                    placeholder="Máximo"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    value={maxPrice}
                    onChange={(event) => setMaxPrice(event.target.value)}
                    autoComplete="off"
                  />
                </div>
              </section>

              <section className="space-y-2">
                <h2 className="font-semibold text-slate-800">Ordenar por</h2>
                <select
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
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
                <Button onClick={handleApplyFilters}>Aplicar filtros</Button>
                <Button variant="secondary" onClick={handleResetFilters}>
                  Limpiar
                </Button>
              </div>
            </CardBody>
          </Card>
        </aside>

        <main className="flex-1 space-y-6">
          {liveAuctions.length > 0 && (
            <Card>
              <CardBody>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-emerald-600">Live ahora</p>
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
              </CardBody>
            </Card>
          )}

          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <p className="text-sm text-slate-600">
              {meta.totalItems} resultados • Página {meta.page} de {meta.totalPages}
            </p>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePageChange("prev")}
                disabled={isLoadingProducts || meta.page === 1}
              >
                Anterior
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handlePageChange("next")}
                disabled={isLoadingProducts || !meta.hasMore}
              >
                Siguiente
              </Button>
            </div>
          </div>

          {isLoadingProducts ? (
            <div className="flex justify-center py-16">
              <div className="h-12 w-12 animate-spin rounded-full border-4 border-indigo-500 border-t-transparent" />
            </div>
          ) : productCards.length > 0 ? (
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {productCards}
            </div>
          ) : (
            <Card className="border-dashed border-slate-300 bg-slate-50 text-center">
              <CardBody className="py-12 text-slate-500">
                No encontramos resultados con los filtros seleccionados. Ajusta tu búsqueda e inténtalo nuevamente.
              </CardBody>
            </Card>
          )}
        </main>
      </div>
    </div>
  );
}
