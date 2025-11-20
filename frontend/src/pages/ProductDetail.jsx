<<<<<<< HEAD
import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useParams } from "react-router-dom";
import { deleteProduct, getProductById, updateProduct, createOrder, createWebpayTransaction } from "../services/api";
import { useNavigate } from "react-router-dom";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { redirectToWebpay } from "../utils/webpay";
=======
﻿import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  deleteProduct,
  getProductById,
  updateProduct,
  createOrder,
  webpayInit,
  askListingQuestion,
} from "../services/api";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { navigateToWebpay } from "../utils/payments";
>>>>>>> Damian

export default function ProductDetail() {
  const { id } = useParams();
  const { updateProductLocal, removeProduct } = useShop();
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", price: "" });
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [questionBusy, setQuestionBusy] = useState(false);
  const [questionSuccess, setQuestionSuccess] = useState("");
  const [questionError, setQuestionError] = useState("");
  const navigate = useNavigate();
<<<<<<< HEAD
  const resolveOrderAmount = (orderData) => {
    if (!orderData) return Number(product?.price || 0);
    if (orderData.total_clp != null) return Math.round(Number(orderData.total_clp));
    if (orderData.amount_clp != null) return Math.round(Number(orderData.amount_clp));
    const unit = Number(orderData.unit_price_clp ?? product?.price ?? 0);
    const qty = Number(orderData.quantity ?? 1);
    return Math.round(unit * qty);
  };
=======
  const orderLockRef = useRef(false);
>>>>>>> Damian

  useEffect(() => {
    let mounted = true;
    (async () => {
      setIsLoading(true);
      try {
        const { data } = await getProductById(id);
        if (mounted) setProduct(data);
      } catch (e) {
        setError("No pudimos cargar el producto");
      } finally {
        setIsLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [id]);

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name || "",
        description: product.description || "",
        price: String(product.price || 0),
      });
    }
  }, [product]);

  useEffect(() => {
    if (product && Number(product.stock) > 0 && quantity > Number(product.stock)) {
      setQuantity(1);
    }
  }, [product?.stock]);

  const isOwner = useMemo(
    () => user && product && product.sellerId && String(user.id) === String(product.sellerId),
    [user, product]
  );

  useEffect(() => {
    if (isOwner && location.hash === "#gestionar") {
      setEditMode(true);
    }
  }, [isOwner, location.hash]);

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-12 w-12 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }
  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto p-6 text-center text-slate-600">
        {error || "Producto no encontrado"}
      </div>
    );
  }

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

  const ensureAuthenticated = () => {
    if (!isAuthenticated) {
      const next = encodeURIComponent(location.pathname);
      navigate(`/login?next=${next}`);
      return false;
    }
    return true;
  };

  const getListingId = () => {
    const listingId = product?.listingId;
    if (!listingId) {
      throw new Error('listingId no disponible');
    }
    return listingId;
  };

  const runWithOrderLock = async (task) => {
    if (!ensureAuthenticated()) return;
    if (orderLockRef.current) return;
    orderLockRef.current = true;
    setCreatingOrder(true);
    try {
      await task();
    } finally {
      orderLockRef.current = false;
      setCreatingOrder(false);
    }
  };

  const handleContactSeller = () => {
    if (!ensureAuthenticated()) return;
    setQuestion('');
    setQuestionError('');
    setQuestionSuccess('');
    setQuestionOpen(true);
  };

  const submitQuestion = async () => {
    if (!product) return;
    setQuestionBusy(true);
    setQuestionError('');
    try {
      await askListingQuestion(product.id, { question });
      setQuestionSuccess('Tu pregunta fue enviada. Te avisaremos cuando el vendedor responda.');
      setQuestion('');
    } catch (e) {
      setQuestionError(e?.response?.data?.message || 'No pudimos enviar la pregunta');
    } finally {
      setQuestionBusy(false);
    }
  };

  const handleBuyNow = async () => {
    try {
      await runWithOrderLock(async () => {
        const listingId = getListingId();
        const { data: order } = await createOrder({ listingId, quantity });
        const { data: init } = await webpayInit(order.id, { 'Idempotency-Key': `pd-${Date.now()}` });
        navigateToWebpay(navigate, {
          orderId: order.id,
          token: init.token,
          url: init.url,
        });
      });
    } catch (e) {
      const message = e.response?.data?.message || 'No se pudo iniciar la compra';
      // eslint-disable-next-line no-alert
      alert(message);
    }
  };

  let imageUrl = product.imageUrl || "";
  try {
    const base = new URL((import.meta.env.VITE_API_URL || 'http://localhost:3001/api')).origin;
    if (imageUrl && imageUrl.startsWith('/uploads')) imageUrl = base + imageUrl;
  } catch {}
  if (!imageUrl) imageUrl = "https://source.unsplash.com/featured/800x600?gaming";

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        <div>
          <img src={imageUrl} alt={product.name} className="w-full rounded-xl border object-cover" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold text-slate-900 mb-2">{product.name}</h1>
          <p className="text-slate-600 mb-4">{product.description}</p>
          <p className="text-lg font-bold text-indigo-600 mb-4">
            {Number(product.price || 0).toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}
          </p>
          <div className="mb-4">
            <label className="text-sm font-medium text-slate-700">Cantidad</label>
            <input
              type="number"
              min={1}
              max={product?.stock && Number(product.stock) > 0 ? Number(product.stock) : 999}
              value={quantity}
              onChange={(e) => {
                const next = Math.max(1, Math.min(Number(e.target.value) || 1, product?.stock || 999));
                setQuantity(next);
              }}
              className="mt-1 w-32 border border-slate-300 rounded-lg px-3 py-2"
            />
            {product.stock ? (
              <p className="text-xs text-slate-500 mt-1">Stock disponible: {product.stock}</p>
            ) : null}
          </div>
          <div className="text-sm text-slate-500 mb-3 space-y-1">
            <p>
              Vendedor:{' '}
              {product.vendorId ? (
                <Link
                  to={`/perfil-publico/${product.vendorId}`}
                  className="font-semibold text-indigo-600 hover:underline"
                >
                  {product.vendorName || "-"}
                </Link>
              ) : (
                <span className="font-medium text-slate-700">{product.vendorName || "-"}</span>
              )}
            </p>
            <p className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                ? {vendorRatingLabel ?? "-"}
              </span>
              <span className="text-xs text-slate-400">
                {product.vendorRatingCount || 0} reseÃ±as Â· {product.vendorTotalSales || product.salesCount || 0} ventas
              </span>
            </p>
          </div>
          <div className="text-sm text-slate-500 mb-4">
            <p>CategorÃ­a: {product.category || "General"}</p>
            {product.deliveryTimeHours ? <p>Entrega estimada: {product.deliveryTimeHours} hrs</p> : null}
            {product.stock ? <p>Stock: {product.stock}</p> : null}
          </div>
          {isOwner ? (
            <div className="space-x-2">
              <button
                type="button"
                onClick={() => setEditMode((v) => !v)}
                className="inline-flex items-center bg-slate-900 text-white px-4 py-2 rounded-lg hover:bg-slate-800"
              >
                {editMode ? "Cancelar" : "Gestionar"}
              </button>
              <button
                type="button"
                className="inline-flex items-center bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700"
                onClick={async () => {
                  if (!window.confirm("Â¿Eliminar este producto?")) return;
                  try {
                    await deleteProduct(product.id);
                    removeProduct(product.id);
                    window.history.length > 1 ? window.history.back() : (window.location.href = "/dashboard");
                  } catch (e) {
                    // eslint-disable-next-line no-alert
                    alert("No se pudo eliminar el producto");
                  }
                }}
              >
                Eliminar
              </button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button
                type="button"
                className="bg-white border px-4 py-2 rounded-lg hover:bg-slate-50 disabled:opacity-60"
                onClick={handleContactSeller}
                disabled={questionBusy}
              >
                Consultar vendedor
              </button>
              <button
                type="button"
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700 disabled:opacity-60"
                onClick={handleBuyNow}
                disabled={creatingOrder}
              >
<<<<<<< HEAD
                Contactar vendedor
              </button>
              <button
                type="button"
                className="bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
                onClick={async () => {
                  try {
                    const listingId = product.listingId;
                    if (!listingId) throw new Error('listingId no disponible');
                    const { data: order } = await createOrder(listingId);
                    const amount = resolveOrderAmount(order);
                    const buyOrder = `PG-${order.id}-${Date.now()}`;
                    const sessionId = `${order.id}-${Date.now()}`;
                    const headers = { 'Idempotency-Key': `pd-${Date.now()}` };
                    const { data: tx } = await createWebpayTransaction(
                      { order_id: order.id, amount, buyOrder, sessionId },
                      headers
                    );
                    redirectToWebpay(tx.url, tx.token);
                  } catch (e) {
                    alert('No se pudo iniciar la compra');
                  }
                }}
              >
                Comprar ahora
=======
                {creatingOrder ? 'Generando orden...' : 'Comprar ahora'}
>>>>>>> Damian
              </button>
            </div>
          )}
        </div>
      </div>

      {isOwner && editMode && (
        <div className="mt-8 border rounded-xl p-4 bg-white">
          <h2 className="text-lg font-semibold mb-3">Editar producto</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Nombre</label>
              <input
                type="text"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Precio (CLP)</label>
              <input
                type="number"
                min="0"
                value={form.price}
                onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-sm font-medium text-slate-700">DescripciÃ³n</label>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
          </div>
          <div className="mt-4">
            <button
              type="button"
              className="inline-flex items-center bg-indigo-600 text-white px-4 py-2 rounded-lg hover:bg-indigo-700"
              onClick={async () => {
                try {
                  const payload = {
                    name: form.name,
                    description: form.description,
                    price: Number(form.price),
                  };
                  const { data } = await updateProduct(product.id, payload);
                  setProduct(data);
                  updateProductLocal(data);
                  setEditMode(false);
                } catch (e) {
                  // eslint-disable-next-line no-alert
                  alert("No se pudo actualizar el producto");
                }
              }}
            >
              Guardar cambios
            </button>
          </div>
        </div>
      )}

      <div id="preguntas" className="mt-10 rounded-xl border border-dashed border-slate-300 bg-white/60 p-4 text-sm text-slate-600">
        ¿Tienes dudas antes de comprar? Usa el botón <span className="font-semibold">“Consultar vendedor”</span> para enviar tu pregunta. 
        Recibirás una respuesta en este mismo sitio y podrás continuar con la compra cuando estés listo.
      </div>

      {questionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setQuestionOpen(false)} />
          <div className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl space-y-3">
            <h3 className="text-lg font-semibold text-slate-900">Consulta al vendedor</h3>
            <p className="text-sm text-slate-500">
              Esta pregunta se enviará como mensaje previo a la compra. El vendedor podrá responderte antes de que completes el pago.
            </p>
            <textarea
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded border border-slate-300 p-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              placeholder="Describe tu duda o requisito"
            />
            {questionError && <div className="text-xs text-rose-600">{questionError}</div>}
            {questionSuccess && <div className="text-xs text-emerald-600">{questionSuccess}</div>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="px-4 py-2 text-sm rounded border border-slate-200"
                onClick={() => {
                  setQuestionOpen(false);
                  setQuestionError('');
                  setQuestionSuccess('');
                }}
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={!question.trim() || questionBusy}
                onClick={submitQuestion}
                className="px-4 py-2 rounded bg-indigo-600 text-white text-sm font-semibold disabled:opacity-60"
              >
                {questionBusy ? 'Enviando…' : 'Enviar pregunta'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}










