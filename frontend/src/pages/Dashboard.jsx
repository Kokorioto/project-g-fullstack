import React, { useMemo } from "react";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import { Link } from "react-router-dom";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { products, removeProduct } = useShop();

  const myProducts = useMemo(() => {
    if (!user) return [];
    return products.filter((product) => product.sellerId && String(product.sellerId) === String(user.id));
  }, [products, user]);

  const handleDelete = (productId) => {
    if (!window.confirm("¿Eliminar esta publicación?")) {
      return;
    }
    removeProduct(productId);
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <h2 className="text-2xl font-semibold text-slate-900 mb-4">
          Inicia sesión para gestionar tus publicaciones
        </h2>
        <Link
          to="/login"
          className="inline-flex items-center px-6 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
        >
          Ir a login
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto py-10 px-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-semibold text-slate-900">Panel de vendedor</h1>
          <p className="text-sm text-slate-500">
            Administra tus productos publicados, revisa estados y mantén tus ofertas actualizadas.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/publicar"
            className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
          >
            Publicar nuevo
          </Link>
          <button
            type="button"
            onClick={logout}
            className="px-4 py-2 border border-slate-300 rounded-lg text-slate-700 hover:bg-slate-100"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {myProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          Aún no publicas productos. Comparte tu primer servicio creativo o cuenta gamer desde el botón â€œPublicar nuevoâ€.
        </div>
      ) : (
        <div className="space-y-4">
          {myProducts.map((product) => (
            <div
              key={product.id}
              className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
            >
              <div>
                <h3 className="text-lg font-semibold text-slate-900">{product.name}</h3>
                <p className="text-sm text-slate-500">{product.category}</p>
                <p className="text-base font-semibold text-indigo-600 mt-1">
                  {currencyFormatter.format(Number(product.price || 0))}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Estado: {product.status === "published" ? "Publicado" : product.status}
                </p>
              </div>
              <div className="flex gap-2">
                <Link
                  to={`/productos/${product.id}`}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-100"
                >
                  Ver ficha
                </Link>
                <button
                  type="button"
                  onClick={() => handleDelete(product.id)}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700"
                >
                  Eliminar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


