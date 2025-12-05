import React from "react";
import { Link } from "react-router-dom";

export default function Footer() {
  return (
    <footer className="w-full border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 text-xs text-slate-500">
        <span className="font-semibold text-slate-600">Project G</span>
        <div className="flex flex-col items-end gap-1 text-right">
          <span>{"\u00a9"} {new Date().getFullYear()} Todos los derechos reservados.</span>
          <Link to="/terminos-y-condiciones" className="text-slate-500 hover:text-slate-700 hover:underline">
            T{"\u00e9"}rminos y Condiciones
          </Link>
        </div>
      </div>
    </footer>
  );
}
