import axios from "axios";

const resolveApiBaseUrl = () => {
  if (import.meta.env.VITE_API_URL) {
    return import.meta.env.VITE_API_URL;
  }
  if (typeof window !== "undefined") {
    const { protocol, hostname, port } = window.location;
    const apiPort = port && port !== "5173" ? port : "3001";
    return `${protocol}//${hostname}:${apiPort}/api`;
  }
  return "http://localhost:3001/api";
};

const API_BASE_URL = resolveApiBaseUrl();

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

// Opcional: si el token es inválido/expira, limpiar sesión para forzar login
// Nota: no limpiamos la sesión automáticamente en 401/403 para evitar
// desconectar al usuario por errores transitorios. El manejo se hace en UI.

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
export const publishProduct = async (data) => {
  // Enviar multipart si viene archivo o dataURL
  const hasFile = data && (data.imageFile instanceof File);
  const isDataUrl = data && typeof data.imageUrl === 'string' && data.imageUrl.startsWith('data:');
  if (hasFile || isDataUrl) {
    const form = new FormData();
    if (data.name) form.append('name', data.name);
    if (data.description) form.append('description', data.description);
    if (data.category) form.append('category', data.category);
    if (data.price != null) form.append('price', String(data.price));
    if (data.deliveryTimeHours != null) form.append('deliveryTimeHours', String(data.deliveryTimeHours));
    if (data.stock != null) form.append('stock', String(data.stock));
    if (hasFile) {
      form.append('image', data.imageFile);
    } else if (isDataUrl) {
      const resp = await fetch(data.imageUrl);
      const blob = await resp.blob();
      const file = new File([blob], 'image.' + (blob.type.split('/')[1] || 'png'), { type: blob.type });
      form.append('image', file);
    }
    return apiClient.post('/products', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  }
  return apiClient.post('/products', data);
};
export const updateProduct = (id, data) => apiClient.put(`/products/${id}`, data);
export const deleteProduct = (id) => apiClient.delete(`/products/${id}`);
// Orders
export const listMySales = () => apiClient.get("/orders/sales");

// New Orders API (escrow)
// Preferir listing_id. Acepta también objeto producto con {listingId}
export const createOrder = (arg) => {
  if (typeof arg === 'object' && arg && arg.listingId) {
    return apiClient.post('/orders', { listing_id: arg.listingId });
  }
  if (typeof arg === 'string') {
    // Asumimos es un listing_id
    return apiClient.post('/orders', { listing_id: arg });
  }
  // compat: si llega product_id (legacy)
  if (typeof arg === 'number') {
    return apiClient.post('/orders', { product_id: arg });
  }
  return Promise.reject(new Error('createOrder requiere listing_id o producto con listingId'));
};
export const listMyOrders = () => apiClient.get('/orders/mine');
export const deliverOrder = (id, delivery_payload) => apiClient.post(`/orders/${id}/deliver`, { delivery_payload });
export const confirmOrder = (id) => apiClient.post(`/orders/${id}/confirm`);
export const disputeOrder = (id, payload) => apiClient.post(`/orders/${id}/dispute`, payload);

// Chat
export const listOrderMessages = (orderId) => apiClient.get(`/orders/${orderId}/messages`);
export const sendOrderMessage = (orderId, { body, imageFile } = {}) => {
  const form = new FormData();
  if (body) form.append('body', body);
  if (imageFile) form.append('image', imageFile);
  return apiClient.post(`/orders/${orderId}/messages`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const markOrderRead = (orderId) => apiClient.post(`/orders/${orderId}/read`);


// Pagos Webpay: crea transacción real (modo integración)
export const createWebpayTransaction = (payload, headers = {}) =>
  apiClient.post('/payments/webpay/create', payload, { headers });

// Notifications
export const listNotifications = () => apiClient.get('/notifications');
export const markNotificationRead = (id) => apiClient.post(`/notifications/${id}/read`);

export default apiClient;
