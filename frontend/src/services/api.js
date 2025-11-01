import axios from "axios";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:3001/api";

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
export const getMe = () => apiClient.get("/users/me");
export const getMyVerificationStatus = () => apiClient.get("/users/me/verification");
export const requestVerification = (data) => apiClient.post("/users/me/verify-request", data);
export const adminListUsers = (params) => apiClient.get("/admin/users", { params });
export const adminCreateUser = (data) => apiClient.post("/admin/users", data);
export const adminUpdateUser = (id, data) => apiClient.patch(`/admin/users/${id}`, data);
export const adminDeleteUser = (id) => apiClient.delete(`/admin/users/${id}`);
export const adminListVerifications = () => apiClient.get("/admin/verifications");
export const adminApproveVerification = (id) => apiClient.post(`/admin/verifications/${id}/approve`);
export const adminRejectVerification = (id) => apiClient.post(`/admin/verifications/${id}/reject`);
export const getProducts = (params) => apiClient.get("/products", { params });
export const getProductById = (id) => apiClient.get(`/products/${id}`);
export const publishProduct = (data) => apiClient.post("/products", data);
export const updateProduct = (id, data) => apiClient.put(`/products/${id}`, data);
export const deleteProduct = (id) => apiClient.delete(`/products/${id}`);
// Orders
export const listMySales = () => apiClient.get("/orders/sales");

export default apiClient;
