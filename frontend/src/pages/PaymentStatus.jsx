import React, { useEffect, useMemo, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";

const STATUS_MESSAGES = {
  paid: {
    title: "Pago confirmado",
    body: "Tu pago fue procesado correctamente. El vendedor recibirá una notificación para entregar el pedido.",
    tone: "success",
  },
  failed: {
    title: "Pago rechazado",
    body: "El pago no pudo completarse. Puedes intentarlo nuevamente desde el detalle de la orden.",
    tone: "error",
  },
  aborted: {
    title: "Pago cancelado",
    body: "Cancelaste el proceso en Webpay. La orden sigue abierta y puedes volver a pagar cuando quieras.",
    tone: "warning",
  },
  error: {
    title: "Algo salió mal",
    body: "No pudimos obtener el estado del pago. Revisa tu conexión o intenta nuevamente en unos minutos.",
    tone: "error",
  },
};

export default function PaymentStatus() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const formRef = useRef(null);

  const token = params.get("token");
  const encodedUrl = params.get("url");
  const redirectUrl = encodedUrl ? decodeURIComponent(encodedUrl) : null;
  const orderId = params.get("order_id");
  const status = params.get("status");

  useEffect(() => {
    if (token && redirectUrl && formRef.current) {
      formRef.current.submit();
    }
  }, [token, redirectUrl]);

  const result = useMemo(() => {
    if (!status) return null;
    return STATUS_MESSAGES[status] || STATUS_MESSAGES.error;
  }, [status]);

  if (token && redirectUrl) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <h1 className="text-2xl font-semibold mb-3">Redirigiendo a Webpay...</h1>
        <p className="text-sm text-slate-600 mb-6">
          Estamos enviando tus datos de pago de forma segura. Si no eres redirigido automáticamente,
          presiona el botón para continuar.
        </p>
        <form method="POST" ref={formRef} action={redirectUrl}>
          <input type="hidden" name="token_ws" value={token} />
          <noscript>
            <button
              type="submit"
              className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
            >
              Ir a Webpay
            </button>
          </noscript>
        </form>
      </div>
    );
  }

  if (result) {
    return (
      <div className="max-w-xl mx-auto py-10 px-4">
        <h1 className="text-2xl font-semibold mb-3">{result.title}</h1>
        <p className="text-slate-600 mb-6">{result.body}</p>
        <div className="flex gap-3">
          {orderId && (
            <button
              type="button"
              className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
              onClick={() => navigate(`/orden/${orderId}`)}
            >
              Ver detalle de la orden
            </button>
          )}
          <button
            type="button"
            className="px-4 py-2 border rounded hover:bg-slate-50"
            onClick={() => navigate("/")}
          >
            Volver al catálogo
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-semibold mb-3">Sin operación de pago</h1>
      <p className="text-slate-600 mb-6">
        No detectamos un pago en curso. Si crees que esto es un error, vuelve al detalle de la orden
        y selecciona “Pagar”.
      </p>
      <button
        type="button"
        className="px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700"
        onClick={() => navigate("/compras")}
      >
        Ir a mis compras
      </button>
    </div>
  );
}
