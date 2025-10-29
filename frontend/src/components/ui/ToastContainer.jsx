import React from "react";
import { useToast } from "../../context/ToastContext";

const typeStyles = {
  success: "bg-emerald-600",
  error: "bg-rose-600",
  info: "bg-slate-800",
  warning: "bg-amber-600",
};

export default function ToastContainer() {
  const { toasts, removeToast } = useToast();

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 w-[92vw] max-w-sm">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`${typeStyles[t.type] ?? typeStyles.info} text-white shadow-lg rounded-lg px-4 py-3 flex items-start gap-3 animate-[fadeIn_200ms_ease-out]`}
          role="alert"
        >
          <div className="flex-1 text-sm leading-5">{t.message}</div>
          <button
            className="/text-white/ hover:opacity-80 focus:outline-none"
            onClick={() => removeToast(t.id)}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

