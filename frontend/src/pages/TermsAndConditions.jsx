import React from "react";
import { TERMS_TEXT, TERMS_TITLE, TERMS_UPDATED_AT } from "../constants/legal";

export default function TermsAndConditions() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-10 space-y-6">
      <h1 className="text-3xl font-bold text-slate-900">{TERMS_TITLE}</h1>
      <p className="text-sm text-slate-600">{TERMS_UPDATED_AT}</p>
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[75vh] overflow-y-auto px-6 py-6 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
          {TERMS_TEXT}
        </div>
      </div>
    </div>
  );
}
