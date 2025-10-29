import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getProductById } from "../services/api";
import { useShop } from "../context/ShopContext";

export default function ProductDetail() {
  const { id } = useParams();
  const { addToCart } = useShop();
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
          <div className="text-sm text-slate-500 mb-4">
            <p>Categoría: {product.category || "General"}</p>
            {product.deliveryTimeHours ? <p>Entrega estimada: {product.deliveryTimeHours} hrs</p> : null}
            {product.stock ? <p>Stock: {product.stock}</p> : null}
          </div>
          <button
            type="button"
            className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700"
            onClick={() => addToCart(product)}
          >
            Agregar al carrito
          </button>
        </div>
      </div>
    </div>
  );
}

