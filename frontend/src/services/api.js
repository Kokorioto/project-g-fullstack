import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
});

apiClient.interceptors.request.use((config) => {
  if (typeof window === "undefined") {
    return config;
  }

  const storedSession = window.localStorage.getItem("project-g-session");
  if (!storedSession) {
    return config;
  }

  try {
    const { token } = JSON.parse(storedSession);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
  } catch (error) {
    console.warn("No se pudo parsear la sesión almacenada", error);
  }

  return config;
});

export const login = (data) => apiClient.post("/users/login", data);
export const register = (data) => apiClient.post("/users/register", data);
export const getProducts = (params) => apiClient.get("/products", { params });
export const getProductById = (id) => apiClient.get(`/products/${id}`);
export const publishProduct = (data) => apiClient.post("/products", data);

export default apiClient;
