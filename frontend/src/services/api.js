import axios from "axios";

const API_BASE_URL = (() => {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL;
  if (typeof window !== "undefined" && window.location) {
    const origin = window.location.origin.replace(/\/+$/, "");
    return `${origin}/api`;
  }
  return "http://localhost:3001/api";
})();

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
    console.warn("No se pudo parsear la sesion almacenada", error);
  }

  return config;
});

// Opcional: si el token es invalido/expira, limpiar sesion para forzar login
// Nota: no limpiamos la sesion automaticamente en 401/403 para evitar
// desconectar al usuario por errores transitorios. El manejo se hace en UI.

export const login = (data) => apiClient.post("/users/login", data);
export const register = (data) => apiClient.post("/users/register", data);
export const getMe = () => apiClient.get("/users/me");
export const getMyVerificationStatus = () => apiClient.get("/users/me/verification");
export const requestVerification = (data) => apiClient.post("/users/me/verify-request", data);
export const sendSupportMessage = (payload) => apiClient.post("/support/contact", payload);
export const getUserPresence = (id) => apiClient.get(`/users/${id}/presence`);
export const getUsersPresence = (ids) => {
  const list = Array.isArray(ids)
    ? ids
    : String(ids || "")
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean);
  const idsParam = list.join(",");
  return apiClient.get("/users/presence", { params: { ids: idsParam } });
};
export const adminListUsers = (params) => apiClient.get("/admin/users", { params });
export const adminCreateUser = (data) => apiClient.post("/admin/users", data);
export const adminUpdateUser = (id, data) => apiClient.patch(`/admin/users/${id}`, data);
export const adminDeleteUser = (id) => apiClient.delete(`/admin/users/${id}`);
export const adminListVerifications = () => apiClient.get("/admin/verifications");
export const adminApproveVerification = (id) => apiClient.post(`/admin/verifications/${id}/approve`);
export const adminRejectVerification = (id) => apiClient.post(`/admin/verifications/${id}/reject`);
export const adminListPayouts = () => apiClient.get('/admin/payouts');
export const adminUpdatePayoutStatus = (id, data) => apiClient.post(`/admin/payouts/${id}/status`, data);
export const adminUpdateKycStatus = (id, data) => apiClient.post(`/admin/users/${id}/kyc`, data);
export const adminPlatformSummary = () => apiClient.get("/admin/finance/platform/summary");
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
    if (data.game) form.append('game', data.game);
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
// Preferir listing_id. Acepta tambien objeto producto con {listingId}
export const createOrder = (arg) => {
  if (typeof arg === 'object' && arg && arg.listingId) {
    const payload = { listing_id: arg.listingId };
    if (arg.quantity) payload.quantity = arg.quantity;
    return apiClient.post('/orders', payload);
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
export const getOrderDetail = (id) => apiClient.get(`/orders/${id}`);
export const startDelivery = (id, data = {}) => {
  const files = Array.isArray(data.files) ? data.files.filter(Boolean) : [];
  const note =
    data.note ||
    data.delivery_note ||
    (typeof data.delivery_payload === "object" ? data.delivery_payload?.note || data.delivery_payload?.text : null);
  const estimate = data.estimateHours ?? data.delivery_estimate_hours ?? data.estimate_hours;
  if (files.length > 0 || note) {
    const form = new FormData();
    if (estimate != null) form.append("estimateHours", String(estimate));
    if (note) form.append("delivery_note", note);
    files.slice(0, 20).forEach((file) => form.append("evidence", file));
    return apiClient.post(`/orders/${id}/start-delivery`, form, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  }
  const body = { ...data };
  if (estimate != null) body.estimateHours = estimate;
  delete body.files;
  delete body.delivery_note;
  return apiClient.post(`/orders/${id}/start-delivery`, body);
};
export const deliverOrder = (id, payload = {}) => {
  const files = Array.isArray(payload.files) ? payload.files.filter(Boolean) : [];
  const note =
    payload.note ||
    payload.delivery_note ||
    (payload.delivery_payload && (payload.delivery_payload.note || payload.delivery_payload.text));
  if (files.length > 0) {
    const form = new FormData();
    if (note) form.append('delivery_note', note);
    files.slice(0, 20).forEach((file) => form.append('evidence', file));
    return apiClient.post(`/orders/${id}/deliver`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }
  const body = {};
  if (payload.delivery_payload) body.delivery_payload = payload.delivery_payload;
  else if (note) body.delivery_payload = { note };
  return apiClient.post(`/orders/${id}/deliver`, body);
};
export const confirmOrder = (id) => apiClient.post(`/orders/${id}/confirm`);
export const disputeOrder = (id, payload) => {
  const reason = payload?.reason || 'sin_detalle';
  return apiClient.post('/disputes', { order_id: id, reason });
};
export const releaseOrder = (id) => apiClient.post(`/orders/${id}/release`);
export const listDisputes = (params) => apiClient.get('/disputes', { params });
export const getDispute = (id) => apiClient.get(`/disputes/${id}`);
export const resolveDispute = (id, data) => apiClient.patch(`/disputes/${id}/resolve`, data);
export const assignDisputeModerator = (id) => apiClient.post(`/disputes/${id}/assign`);

// Chat
export const listOrderMessages = (orderId, options = {}) => {
  const params = {};
  if (options.includeEvidence) params.include_evidence = true;
  return apiClient.get(`/orders/${orderId}/messages`, { params });
};
export const sendOrderMessage = (orderId, { body, imageFile } = {}) => {
  const form = new FormData();
  if (body) form.append('body', body);
  if (imageFile) form.append('image', imageFile);
  return apiClient.post(`/orders/${orderId}/messages`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
};

export const markOrderRead = (orderId) => apiClient.post(`/orders/${orderId}/read`);
export const rateOrder = (orderId, payload) => apiClient.post(`/orders/${orderId}/rate`, payload);


// Payments (simulado)
export const webpayInit = (order_id, headers = {}) =>
  apiClient.post('/payments/webpay/init', { order_id }, { headers });
export const walletTopupInit = (payload, headers = {}) =>
  apiClient.post('/wallet/topup/webpay/init', payload, { headers });

// Notifications
export const listNotifications = () => apiClient.get('/notifications');
export const markNotificationRead = (id) => apiClient.post(`/notifications/${id}/read`);
export const getPublicProfile = (id) => apiClient.get(`/users/${id}/public-profile`);
export const getFinancialProfile = () => apiClient.get('/users/me/financial');
export const updateFinancialProfile = (payload) => apiClient.put('/users/me/financial', payload);
export const listMyPayouts = () => apiClient.get('/users/me/payouts');
export const requestPayout = (payload) => apiClient.post('/users/me/payouts', payload);

// Buy orders
export const listBuyOrders = (params) => apiClient.get('/buy-orders', { params });
export const listMyBuyOrders = () => apiClient.get('/buy-orders/mine');
export const createBuyOrder = (data) => apiClient.post('/buy-orders', data);
export const cancelBuyOrder = (id) => apiClient.patch(`/buy-orders/${id}/cancel`);
export const listGames = () => apiClient.get('/products/games');
export const askListingQuestion = (id, payload) => apiClient.post(`/products/${id}/questions`, payload);
export const getListingQuestions = (id) => apiClient.get(`/products/${id}/questions`);
export const answerListingQuestion = (listingId, questionId, payload) =>
  apiClient.post(`/products/${listingId}/questions/${questionId}/answer`, payload);

// Subastas en vivo
export const listAuctions = () => apiClient.get('/auctions');
export const getAuction = (id) => apiClient.get(`/auctions/${id}`);
// INICIO CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
export const listAuctionMessages = (id) => apiClient.get(`/auctions/${id}/messages`);
export const sendAuctionMessage = (id, payload = {}) =>
  apiClient.post(`/auctions/${id}/messages`, { message: payload.message || payload.body || payload.text || payload });
// FIN CAMBIO CHAT SUBASTA (REUTILIZAR LOGICA VENDEDOR-COMPRADOR)
export const startAuction = (payload) => apiClient.post('/auctions', payload);
export const placeBid = (id, amount) => apiClient.post(`/auctions/${id}/bids`, { amount });
export const closeAuction = (id) => apiClient.post(`/auctions/${id}/close`);
export const setAuctionPreview = (id, preview_image) =>
  apiClient.patch(`/auctions/${id}/preview`, { preview_image });
export const enterAuctionView = (id) => apiClient.post(`/auctions/${id}/viewers/enter`);
export const leaveAuctionView = (id) => apiClient.post(`/auctions/${id}/viewers/leave`);

// Wallet y planes
export const getWallet = () => apiClient.get('/wallet');
export const creditWallet = (payload) => apiClient.post('/wallet/credit', payload);
export const debitWallet = (payload) => apiClient.post('/wallet/debit', payload);
export const listPlans = () => apiClient.get('/plans');
export const getMyPlan = () => apiClient.get('/plans/me');
export const subscribePlan = (planId, method) => {
  const payload = typeof planId === "object" ? { ...planId } : { planId };
  if (method) payload.method = method;
  return apiClient.post('/plans/subscribe', payload);
};

export default apiClient;
