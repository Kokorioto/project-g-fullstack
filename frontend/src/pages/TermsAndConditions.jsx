import React from "react";
import { TERMS_AND_CONDITIONS_TEXT } from "../constants/terms";

export default function TermsAndConditions() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <div className="rounded-3xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-6 py-4">
          <h1 className="text-2xl font-bold text-slate-900">Términos y Condiciones</h1>
          <p className="text-sm text-slate-500">Lectura obligatoria antes de usar la plataforma</p>
        </div>
        <div className="max-h-[70vh] overflow-y-auto px-6 py-5 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
          {TERMS_AND_CONDITIONS_TEXT}
        </div>
      </div>
    </div>
  );
}
