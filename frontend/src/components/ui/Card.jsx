import React from "react";

export function Card({ className = "", children, ...props }) {
  return (
    <div
      className={["bg-white border border-slate-200 rounded-2xl shadow-sm", className].filter(Boolean).join(" ")}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ className = "", children, ...props }) {
  return (
    <div className={["px-4 py-3 border-b border-slate-200", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export function CardTitle({ className = "", children, ...props }) {
  return (
    <h3 className={["text-lg font-semibold text-slate-900", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </h3>
  );
}

export function CardBody({ className = "", children, ...props }) {
  return (
    <div className={["px-4 py-3", className].filter(Boolean).join(" ")} {...props}>
      {children}
    </div>
  );
}

export default Card;
