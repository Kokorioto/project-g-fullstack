import React, { useMemo } from "react";
import { useShop } from "../../context/ShopContext";

export default function CartDrawer({ open, onClose }) {
  const { cartItems, removeFromCart, clearCart } = useShop();

  const total = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.price || 0), 0),
    [cartItems]
  );

  return (
    <div className={`fixed inset-0 ${open ? "pointer-events-auto" : "pointer-events-none"}`} aria-hidden={!open}>
      {/* Overlay */}
      <div
        className={`absolute inset-0 bg-black/40 transition-opacity ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
      />
      {/* Panel */}
      <aside
        className={`absolute right-0 top-0 h-full w-full max-w-md bg-white shadow-xl border-l border-slate-200 transition-transform ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between p-4 border-b">
          <h2 className="text-lg font-semibold text-slate-800">Tu Carrito</h2>
          <button onClick={onClose} className="text-slate-500 hover:text-slate-700">Cerrar</button>
        </div>
        <div className="p-4 space-y-3 overflow-y-auto h-[calc(100%-9rem)]">
          {cartItems.length === 0 ? (
            <p className="text-slate-500">Aún no agregas productos.</p>
          ) : (
            cartItems.map((item) => (
              <div key={item.id} className="flex items-center gap-3 border rounded-lg p-3">
                <img
                  src={item.imageUrl || "https://source.unsplash.com/featured/100x100?gaming"}
                  alt={item.name}
                  className="w-16 h-16 object-cover rounded"
                />
                <div className="flex-1">
                  <p className="font-medium text-slate-800 line-clamp-1">{item.name}</p>
                  <p className="text-sm text-slate-500 line-clamp-2">{item.description}</p>
                  <p className="text-sm font-semibold text-slate-900 mt-1">${" "}{Number(item.price || 0).toLocaleString("es-CL")}</p>
                </div>
                <button
                  className="text-red-600 hover:text-red-700"
                  onClick={() => removeFromCart(item.id)}
                >
                  Quitar
                </button>
              </div>
            ))
          )}
        </div>
        <div className="p-4 border-t space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Total</span>
            <span className="text-lg font-bold text-slate-900">{total.toLocaleString("es-CL", { style: "currency", currency: "CLP", minimumFractionDigits: 0 })}</span>
          </div>
          <div className="flex gap-2">
            <button className="flex-1 bg-slate-100 text-slate-700 py-2 rounded-lg hover:bg-slate-200" onClick={clearCart}>Vaciar</button>
            <a href="/checkout" className="flex-1 text-center bg-blue-600 text-white py-2 rounded-lg hover:bg-blue-700" onClick={onClose}>Ir a pagar</a>
          </div>
        </div>
      </aside>
    </div>
  );
}
