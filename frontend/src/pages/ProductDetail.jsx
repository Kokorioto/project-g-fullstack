import React, { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { useParams } from "react-router-dom";
import { deleteProduct, getProductById, updateProduct } from "../services/api";
import { useShop } from "../context/ShopContext";
import { useAuth } from "../context/AuthContext";

export default function ProductDetail() {
  const { id } = useParams();
  const { addToCart, updateProductLocal, removeProduct } = useShop();
  const { user } = useAuth();
  const location = useLocation();
  const [editMode, setEditMode] = useState(false);
  const [form, setForm] = useState({ name: "", description: "", price: "" });
  const [product, setProduct] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");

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

  const imageUrl = product.imageUrl || "https://source.unsplash.com/featured/800x600?gaming";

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
          <div className="text-sm text-slate-500 mb-3">
            <p>Vendedor: <span className="font-medium text-slate-700">{product.vendorName || "-"}</span></p>
            <p>Reputación: {product.vendorRating ? `★ ${product.vendorRating}` : "★ -"} · {product.salesCount || 0} ventas</p>
          </div>
          <div className="text-sm text-slate-500 mb-4">
            <p>Categoría: {product.category || "General"}</p>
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
                  if (!window.confirm("¿Eliminar este producto?")) return;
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
            <button
              type="button"
              className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
              onClick={() => addToCart(product)}
            >
              Agregar al carrito
            </button>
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
              <label className="block text-sm font-medium text-slate-700">Descripción</label>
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
    </div>
  );
}

