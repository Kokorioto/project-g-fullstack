export function redirectToWebpay(url, token) {
  if (typeof document === 'undefined') {
    throw new Error('redirectToWebpay solo funciona en el navegador');
  }
  if (!url || !token) {
    throw new Error('URL y token son obligatorios para redirigir a Webpay');
  }
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = url;

  const input = document.createElement('input');
  input.type = 'hidden';
  input.name = 'token_ws';
  input.value = token;
  form.appendChild(input);

  form.style.display = 'none';
  document.body.appendChild(form);
  form.submit();
  setTimeout(() => {
    document.body.removeChild(form);
  }, 0);
}

export default { redirectToWebpay };
