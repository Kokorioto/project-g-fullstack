import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";
import { getProducts, publishProduct as publishProductRequest } from "../services/api";

const ShopContext = createContext(null);

export function ShopProvider({ children }) {
  const [products, setProducts] = useState([]);
  const [cartItems, setCartItems] = useState([]);
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [productFilters, setProductFilters] = useState({
    search: "",
    categories: [],
    minPrice: "",
    maxPrice: "",
    game: "",
    sort: "newest",
    page: 1,
    limit: 24,
  });
  const [meta, setMeta] = useState({
    page: 1,
    limit: 24,
    totalItems: 0,
    totalPages: 1,
    hasMore: false,
  });

  const fetchProducts = useCallback(
    async (overrides = {}) => {
      const params = { ...productFilters, ...overrides };
      setIsLoadingProducts(true);
      try {
        const { data } = await getProducts({
          search: params.search || undefined,
          categories:
            params.categories && params.categories.length > 0
              ? params.categories.join(",")
              : undefined,
          minPrice: params.minPrice || undefined,
          maxPrice: params.maxPrice || undefined,
          game: params.game || undefined,
          sort: params.sort,
          page: params.page,
          limit: params.limit,
        });

        setProducts(data.items);
        setMeta(data.meta);
        setProductFilters(params);
        return { success: true, data };
      } catch (error) {
        console.error("Error al cargar productos", error);
        return {
          success: false,
          message: error.response?.data?.message || "No se pudieron cargar los productos",
        };
      } finally {
        setIsLoadingProducts(false);
      }
    },
    [productFilters]
  );

  const publishProduct = useCallback(async (payload) => {
    const { data } = await publishProductRequest(payload);
    setProducts((prev) => [data, ...prev]);
    return data;
  }, []);

  const addToCart = useCallback((product) => {
    if (!product) return;
    setCartItems([product]);
  }, []);

  const removeProduct = useCallback((productId) => {
    setProducts((prev) => prev.filter((product) => product.id !== productId));
  }, []);

  const updateProductLocal = useCallback((updated) => {
    if (!updated || !updated.id) return;
    setProducts((prev) => prev.map((p) => (p.id === updated.id ? { ...p, ...updated } : p)));
  }, []);

  const removeFromCart = useCallback((productId) => {
    setCartItems((prev) => prev.filter((item) => item.id !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
  }, []);

  const value = useMemo(
    () => ({
      products,
      cartItems,
      isLoadingProducts,
      productFilters,
      meta,
      fetchProducts,
      publishProduct,
      addToCart,
      removeProduct,
      updateProductLocal,
      removeFromCart,
      clearCart,
      setProductFilters,
    }),
    [
      products,
      cartItems,
      isLoadingProducts,
      productFilters,
      meta,
      fetchProducts,
      publishProduct,
      addToCart,
      removeProduct,
      updateProductLocal,
      removeFromCart,
      clearCart,
    ]
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop() {
  return useContext(ShopContext);
}
