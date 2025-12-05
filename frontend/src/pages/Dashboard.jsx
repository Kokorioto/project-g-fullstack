import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useShop } from "../context/ShopContext";
import { Link } from "react-router-dom";
import { deleteProduct as deleteProductRequest } from "../services/api";
import { listMySales } from "../services/api";
import { useToast } from "../context/ToastContext";

const currencyFormatter = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  minimumFractionDigits: 0,
});

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { products, removeProduct } = useShop();
  const { addToast } = useToast();
  const [sales, setSales] = useState([]);
  const [salesStatus, setSalesStatus] = useState("");
  const [loadingSales, setLoadingSales] = useState(true);

  const myProducts = useMemo(() => {
    if (!user) return [];
    return products.filter(
      (product) => product.sellerId && String(product.sellerId) === String(user.id)
    );
  }, [products, user]);

  useEffect(() => {
    let mounted = true;
    if (!user) return () => {};
    (async () => {
      setLoadingSales(true);
      try {
        const { data } = await listMySales();
        if (mounted) setSales(Array.isArray(data) ? data : []);
      } catch (e) {
        addToast("No se pudieron cargar tus ventas", "error");
      } finally {
        if (mounted) setLoadingSales(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [user]);

  const filteredSales = useMemo(() => {
    if (!salesStatus) return sales;
    return sales.filter((s) => s.status === salesStatus);
  }, [sales, salesStatus]);

  const totalRevenue = useMemo(() => {
    return filteredSales.reduce((sum, s) => {
      const net =
        s.seller_net_amount ??
        s.seller_amount ??
        s.price_base ??
        s.total_clp ??
        s.total ??
        0;
      return sum + Number(net || 0);
    }, 0);
  }, [filteredSales]);

  const userBalance = useMemo(() => {
    if (!user) return 0;
    const candidateKeys = ["balance_clp", "balance", "walletBalance", "saldo", "saldo_clp"];
    let base = 0;
    for (const key of candidateKeys) {
      if (user[key] == null) continue;
      const numeric = Number(user[key]);
      if (!Number.isNaN(numeric)) {
        base = numeric;
        break;
      }
    }
    if (typeof window !== "undefined") {
      try {
        const stored = window.localStorage.getItem("project-g-auction-wallet");
        const extra = Number(stored);
        if (!Number.isNaN(extra)) base += extra;
      } catch {
        /* ignore */
      }
    }
    return base;
  }, [user]);

  const handleDelete = async (productId) => {
    if (!window.confirm("¿Eliminar esta publicación?")) return;
    try {
      await deleteProductRequest(productId);
      removeProduct(productId);
    } catch (e) {
      alert("No se pudo eliminar el producto");
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto py-16 px-4 text-center">
        <h2 className="text-2xl font-semibold text-slate-900 mb-4">
          Inicia sesión para gestionar tus publicaci?nes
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
          <div className="mt-2 flex items-center gap-3 text-xs">
            <span className="uppercase text-slate-500">Plan actual</span>
            <span className={user?.premium_plan === "pro" ? "rounded-full px-3 py-1 font-semibold bg-indigo-600 text-white" : "rounded-full px-3 py-1 font-semibold bg-slate-200 text-slate-700"}>
              {user?.premium_plan === "pro" ? "Plan Pro" : "Plan Gratuito"}
            </span>
            <Link to="/planes" className="font-semibold text-indigo-600 hover:text-indigo-700">
              Administrar suscripción
            </Link>
          </div>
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

      <section className="mb-8">
        <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-900 text-white p-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-white/60">Saldo disponible</p>
            <p className="text-3xl font-semibold mt-1">{currencyFormatter.format(userBalance)} CLP</p>
            <p className="text-sm text-white/70">Recarga fondos en CLP para tus subastas y compras.</p>
          </div>
          <div className="flex flex-col gap-2 text-sm text-white/80">
            <span>Recuerda completar el flujo de Webpay para reflejar la recarga.</span>
            <Link
              to="/recargar"
              className="inline-flex items-center justify-center rounded-xl border border-white/30 px-4 py-2 font-semibold hover:bg-white/10 transition-colors"
            >
              Recargar saldo
            </Link>
          </div>
        </div>
      </section>

      {myProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-slate-500">
          Aún no publicas productos. Comparte tu primer servicio creativo o cuenta gamer desde el botón “Publicar nuevo”.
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
                <Link
                  to={`/productos/${product.id}#gestionar`}
                  className="px-4 py-2 border border-slate-300 rounded-lg text-sm text-slate-700 hover:bg-slate-100"
                >
                  Editar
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

      <div className="mt-10" />
      <section className="bg-white border border-slate-200 rounded-2xl p-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-3">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Mis ventas</h2>
            <p className="text-sm text-slate-500">Resumen de órdenes vendidas (demo).</p>
          </div>
          <div className="flex items-center gap-2">
            <select
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              value={salesStatus}
              onChange={(e) => setSalesStatus(e.target.value)}
            >
              <option value="">Todas</option>
              <option value="pending">Pendientes</option>
              <option value="paid">Pagadas</option>
            </select>
            <div className="text-sm text-slate-600">
              Total neto: <span className="font-semibold text-slate-900">{totalRevenue.toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</span>
            </div>
          </div>
        </div>
        {loadingSales ? (
          <div className="text-sm text-slate-500">Cargando ventas...</div>
        ) : filteredSales.length === 0 ? (
          <div className="text-sm text-slate-500">No hay ventas con el filtro seleccionado.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm text-slate-700">
              <thead>
                <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-3">Fecha</th>
                  <th className="px-4 py-3">Producto</th>
                  <th className="px-4 py-3">Comprador</th>
                  <th className="px-4 py-3">Cant.</th>
                  <th className="px-4 py-3">Unitario</th>
                  <th className="px-4 py-3">Montos</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.map((s) => (
                  <tr key={s.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 text-xs text-slate-500">{new Date(s.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <img src={s.product?.image_url || "https://source.unsplash.com/featured/64x64?gaming"} alt="" className="w-10 h-10 rounded object-cover border" />
                        <div>
                          <div className="font-medium text-slate-900">{s.product?.name}</div>
                          <div className="text-xs text-slate-500">#{s.product?.id?.slice(0, 8)}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-sm">{s.buyer?.name || "-"}</div>
                      <div className="text-xs text-slate-500">{s.buyer?.email_masked || ""}</div>
                    </td>
                    <td className="px-4 py-3">{s.quantity}</td>
                    <td className="px-4 py-3">{Number(s.unit_price_clp || 0).toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</td>
                    <td className="px-4 py-3 font-semibold">
                      <div className="text-slate-900">
                        {currencyFormatter.format(
                          Number(
                            s.seller_net_amount ??
                              s.seller_amount ??
                              s.price_base ??
                              s.total_clp ??
                              s.total ??
                              0
                          )
                        )}{" "}
                        <span className="text-xs font-normal text-slate-500">neto vendedor</span>
                      </div>
                      <div className="text-xs text-slate-500">
                        Comprador paga{" "}
                        {currencyFormatter.format(Number(s.buyer_total ?? s.total_clp ?? s.total ?? 0))}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${s.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                        {s.status === 'paid' ? 'Pagada' : s.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
