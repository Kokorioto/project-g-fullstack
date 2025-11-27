import React from "react";

export default function Footer() {
  return (
    <footer className="w-full border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 text-xs text-slate-500">
        <span className="font-semibold text-slate-600">Project G</span>
        <span>© {new Date().getFullYear()} Todos los derechos reservados.</span>
      </div>
    </footer>
  );
}
