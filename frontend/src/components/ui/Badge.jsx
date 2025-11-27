import React from "react";

const variants = {
  success: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-700 border-amber-200",
  danger: "bg-rose-50 text-rose-700 border-rose-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
};

export default function Badge({ variant = "neutral", className = "", children, ...props }) {
  const cls = [
    "inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide",
    variants[variant] || variants.neutral,
    className,
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <span className={cls} {...props}>
      {children}
    </span>
  );
}
