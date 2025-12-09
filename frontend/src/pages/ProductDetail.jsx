import React, { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import {
  deleteProduct,
  getProductById,
  updateProduct,
  createOrder,
  webpayInit,
  askListingQuestion,
  getListingQuestions,
  answerListingQuestion,
} from "../services/api";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";
import { navigateToWebpay } from "../utils/payments";
import Button from "../components/ui/Button";
import Card, { CardBody, CardTitle } from "../components/ui/Card";
import Badge from "../components/ui/Badge";
import PriceBreakdownPreview from "../components/PriceBreakdownPreview";
import UserStatusBadge from "../components/UserStatusBadge";

export default function ProductDetail() {
  const { id } = useParams();
  const { updateProductLocal, removeProduct } = useShop();
  const { user, isAuthenticated } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({
    name: "",
    description: "",
    price: "",
    stock: "",
    imageUrl: "",
    status: "published",
  });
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
  const [questions, setQuestions] = useState([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState("");
  const [replyDrafts, setReplyDrafts] = useState({});
  const orderLockRef = useRef(false);

  const isOwner = useMemo(
    () => user && product && product.sellerId && String(user.id) === String(product.sellerId),
    [user, product]
  );
  const sellerId = useMemo(() => {
    if (!product) return null;
    return product.sellerId || product.vendorId || product.seller_id || product.vendor_id || null;
  }, [product]);
  const sellerName = product?.vendorName || "Desconocido";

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
    return () => {
      mounted = false;
    };
  }, [id]);

  useEffect(() => {
    if (product) {
      setForm({
        name: product.name || "",
        description: product.description || "",
        price: String(product.price || 0),
        stock: product.stock != null ? String(product.stock) : "",
        imageUrl: product.imageUrl || "",
        status: product.status || "published",
      });
    }
  }, [product]);

  useEffect(() => {
    if (product && Number(product.stock) > 0 && quantity > Number(product.stock)) {
      setQuantity(1);
    }
  }, [product?.stock, quantity]);

  useEffect(() => {
    if (isOwner && location.hash === "#gestionar") {
      setEditMode(true);
    }
  }, [isOwner, location.hash]);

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
      throw new Error("listingId no disponible");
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
    setQuestion("");
    setQuestionError("");
    setQuestionSuccess("");
    setQuestionOpen(true);
  };

  const loadQuestions = async () => {
    if (!product) return;
    setQuestionsLoading(true);
    setQuestionsError("");
    try {
      const { data } = await getListingQuestions(product.id);
      setQuestions(data || []);
    } catch (e) {
      setQuestionsError(e?.response?.data?.message || "No se pudieron cargar las consultas");
    } finally {
      setQuestionsLoading(false);
    }
  };

  const submitQuestion = async () => {
    if (!product) return;
    const body = (question || "").trim();
    if (!body) {
      setQuestionError("Escribe una pregunta antes de enviar.");
      return;
    }
    setQuestionBusy(true);
    setQuestionError("");
    try {
      await askListingQuestion(product.id, { question: body });
      setQuestionSuccess("Tu pregunta fue enviada. Te avisaremos cuando el vendedor responda.");
      setQuestion("");
      setQuestionOpen(false);
      loadQuestions();
    } catch (e) {
      setQuestionError(e?.response?.data?.message || "No pudimos enviar la pregunta");
    } finally {
      setQuestionBusy(false);
    }
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search || "");
    if (params.get("consultar") === "1") {
      handleContactSeller();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, product]);

  useEffect(() => {
    loadQuestions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  const handleBuyNow = async () => {
    if (Number(product?.stock || 0) <= 0) {
      window.alert("Sin stock disponible.");
      return;
    }
    try {
      await runWithOrderLock(async () => {
        const listingId = getListingId();
        const { data: order } = await createOrder({ listingId, quantity });
        const { data: init } = await webpayInit(order.id, { "Idempotency-Key": `pd-${Date.now()}` });
        navigateToWebpay(navigate, {
          orderId: order.id,
          token: init.token,
          url: init.url,
        });
      });
    } catch (e) {
      const message = e?.response?.data?.message || "No se pudo iniciar la compra";
      alert(message);
    }
  };

  if (isLoading) {
    return (
      <div className="flex justify-center py-16">
        <div className="h-12 w-12 rounded-full border-4 border-indigo-500 border-t-transparent animate-spin" />
      </div>
    );
  }
  if (error || !product) {
    return <div className="mx-auto max-w-3xl p-6 text-center text-slate-600">{error || "Producto no encontrado"}</div>;
  }

  const vendorRatingValue =
    typeof product.vendorRating === "number"
      ? product.vendorRating
      : product.vendorRating != null
      ? Number(product.vendorRating)
      : null;
  const vendorRatingLabel =
    vendorRatingValue !== null && Number.isFinite(vendorRatingValue) ? vendorRatingValue.toFixed(1) : null;
  const unitPrice = Number(product.price || 0);

  let imageUrl = product.imageUrl || "";
  try {
    const base = new URL((import.meta.env.VITE_API_URL || "http://localhost:3001/api")).origin;
    if (imageUrl && imageUrl.startsWith("/uploads")) imageUrl = base + imageUrl;
  } catch {}
  if (!imageUrl) imageUrl = "https://source.unsplash.com/featured/800x600?gaming";

  const stockBadge =
    Number(product.stock || 0) > 0 ? <Badge variant="success">En stock</Badge> : <Badge variant="danger">Sin stock</Badge>;
  const statusBadge =
    product.status === "archived" ? <Badge variant="warning">Archivado</Badge> : <Badge variant="success">Publicado</Badge>;

  return (
    <div className="space-y-8">
      <Card>
        <CardBody className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <div className="space-y-4">
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              <img src={imageUrl} alt={product.name} className="h-80 w-full object-cover" />
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
              {stockBadge}
              {statusBadge}
              {vendorRatingLabel && <Badge variant="warning">⭐ {vendorRatingLabel}</Badge>}
              <div className="flex items-center gap-2">
                <p className="font-semibold text-slate-800">Vendedor: {sellerName}</p>
                {sellerId && <UserStatusBadge userId={sellerId} />}
              </div>
              {product.vendorTotalSales != null && <p>{product.vendorTotalSales} ventas completadas</p>}
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <CardTitle className="text-2xl">{product.name}</CardTitle>
              {product.gameName && <p className="text-sm font-semibold text-indigo-600">Juego: {product.gameName}</p>}
              <p className="leading-relaxed text-slate-600">{product.description}</p>
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm text-slate-500">Precio</p>
              <p className="text-3xl font-bold text-indigo-600">
                {unitPrice.toLocaleString("es-CL", {
                  style: "currency",
                  currency: "CLP",
                  minimumFractionDigits: 0,
                })}
              </p>
              <PriceBreakdownPreview priceBase={unitPrice} className="mt-1" />
              <div className="space-y-1">
                <label className="text-sm font-medium text-slate-700">Cantidad</label>
                <input
                  type="number"
                  min={1}
                  max={product?.stock && Number(product.stock) > 0 ? Number(product.stock) : 1}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value) || 1)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {product.stock ? (
                  <p className="text-xs text-slate-500">Stock disponible: {product.stock}</p>
                ) : (
                  <p className="text-xs text-rose-500">Sin stock</p>
                )}
              </div>

              {isOwner ? (
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => setEditMode((v) => !v)}>
                    {editMode ? "Cancelar" : "Gestionar"}
                  </Button>
                  <Button
                    variant="danger"
                    onClick={async () => {
                      if (!window.confirm("¿Eliminar este producto?")) return;
                      try {
                        await deleteProduct(product.id);
                        removeProduct(product.id);
                        window.history.length > 1 ? window.history.back() : (window.location.href = "/dashboard");
                      } catch (e) {
                        alert("No se pudo eliminar el producto");
                      }
                    }}
                  >
                    Eliminar
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button variant="secondary" className="w-full" onClick={handleContactSeller} disabled={questionBusy}>
                    Consultar vendedor
                  </Button>
                  <Button
                    className="w-full"
                    onClick={handleBuyNow}
                    disabled={creatingOrder || Number(product.stock || 0) <= 0}
                  >
                    {Number(product.stock || 0) <= 0 ? "Sin stock" : creatingOrder ? "Generando orden..." : "Comprar ahora"}
                  </Button>
                </div>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      {isOwner && editMode && (
        <Card>
          <CardBody className="space-y-4">
            <CardTitle>Editar producto</CardTitle>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="block text-sm font-medium text-slate-700">Nombre</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Precio (CLP)</label>
                <input
                  type="number"
                  min="0"
                  value={form.price}
                  onChange={(e) => setForm((p) => ({ ...p, price: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Stock</label>
                <input
                  type="number"
                  min="0"
                  value={form.stock}
                  onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Imagen (URL o dataURL)</label>
                <input
                  type="text"
                  value={form.imageUrl}
                  onChange={(e) => setForm((p) => ({ ...p, imageUrl: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700">Estado</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                >
                  <option value="published">Publicado</option>
                  <option value="archived">Inactivo / archivado</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-slate-700">Descripción</label>
                <textarea
                  rows={4}
                  value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>
            <div className="pt-2">
              <Button
                onClick={async () => {
                  try {
                    const payload = {
                      name: form.name,
                      description: form.description,
                      price: Number(form.price),
                      stock: form.stock === "" ? undefined : Number(form.stock),
                      imageUrl: form.imageUrl || undefined,
                      status: form.status,
                    };
                    const { data } = await updateProduct(product.id, payload);
                    setProduct(data);
                    updateProductLocal(data);
                    setEditMode(false);
                  } catch (e) {
                    alert(e?.response?.data?.message || "No se pudo actualizar el producto");
                  }
                }}
              >
                Guardar cambios
              </Button>
            </div>
          </CardBody>
        </Card>
      )}

      <Card id="preguntas" className="border-dashed border-slate-300 bg-white/80">
        <CardBody className="space-y-2 text-sm text-slate-600">
          <p className="font-semibold text-slate-900">¿Tienes dudas antes de comprar?</p>
          <p>
            Usa el botón <span className="font-semibold">"Consultar vendedor"</span> para enviar tu pregunta. Recibirás
            una respuesta en este mismo sitio y podrás continuar con la compra cuando estés listo.
          </p>
        </CardBody>
      </Card>

      <Card className="bg-white">
        <CardBody className="space-y-3">
          <CardTitle>Consultas y respuestas</CardTitle>
          {questionsLoading && <p className="text-sm text-slate-500">Cargando consultas…</p>}
          {questionsError && (
            <p className="text-sm text-rose-600">
              {questionsError}{" "}
              <button className="underline" onClick={loadQuestions}>
                Reintentar
              </button>
            </p>
          )}
          {!questionsLoading && !questionsError && questions.length === 0 && (
            <p className="text-sm text-slate-500">Aún no hay consultas para este ítem.</p>
          )}
          <div className="space-y-3">
            {questions.map((q) => {
              const draft = replyDrafts[q.id] ?? "";
              const canAnswer = isOwner && !q.answer;
              return (
                <div key={q.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between text-sm text-slate-600">
                    <span className="font-semibold text-slate-800">{q.buyer_name || "Comprador"}</span>
                    <span>{new Date(q.created_at).toLocaleString()}</span>
                  </div>
                  <p className="mt-1 text-slate-800">{q.question}</p>
                  {q.answer ? (
                    <div className="mt-2 rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                      <span className="font-semibold">Respuesta:</span> {q.answer}
                    </div>
                  ) : (
                    <div className="mt-2 text-sm text-slate-500">Pendiente de respuesta</div>
                  )}
                  {canAnswer && (
                    <div className="mt-2 space-y-2">
                      <textarea
                        rows={2}
                        value={draft}
                        onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        placeholder="Escribe tu respuesta"
                      />
                      <div className="flex justify-end">
                        <Button
                          size="sm"
                          onClick={async () => {
                            const body = (replyDrafts[q.id] || "").trim();
                            if (!body) return;
                            try {
                              await answerListingQuestion(product.id, q.id, { answer: body });
                              setReplyDrafts((prev) => ({ ...prev, [q.id]: "" }));
                              loadQuestions();
                            } catch (e) {
                              alert(e?.response?.data?.message || "No se pudo enviar la respuesta");
                            }
                          }}
                        >
                          Responder
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardBody>
      </Card>

      {questionOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center px-4">
          <div className="absolute inset-0 bg-slate-900/60" onClick={() => setQuestionOpen(false)} />
          <div className="relative w-full max-w-lg space-y-3 rounded-2xl bg-white p-6 shadow-2xl">
            <h3 className="text-lg font-semibold text-slate-900">Consulta al vendedor</h3>
            <p className="text-sm text-slate-500">Envía tu pregunta y el vendedor responderá en el chat protegido de la orden.</p>
            {questionError && (
              <div className="rounded border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{questionError}</div>
            )}
            {questionSuccess && (
              <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {questionSuccess}
              </div>
            )}
            <textarea
              rows={4}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setQuestionOpen(false)}>
                Cancelar
              </Button>
              <Button onClick={submitQuestion} disabled={questionBusy}>
                {questionBusy ? "Enviando..." : "Enviar"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
