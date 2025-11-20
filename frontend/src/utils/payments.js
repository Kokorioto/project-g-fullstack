export const navigateToWebpay = (navigate, { orderId, token, url }) => {
  if (!navigate || !token || !url) {
    throw new Error("Datos de Webpay incompletos");
  }
  const params = new URLSearchParams();
  if (orderId) params.set("order_id", orderId);
  params.set("token", token);
  params.set("url", encodeURIComponent(url));
  navigate(`/pago?${params.toString()}`);
};

export default { navigateToWebpay };
