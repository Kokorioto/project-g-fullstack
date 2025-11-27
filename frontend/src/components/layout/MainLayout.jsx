import React from "react";
import Footer from "./Footer";

export default function MainLayout({ children }) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <main className="mx-auto w-full max-w-6xl px-4 py-8 flex-1">{children}</main>
      <Footer />
    </div>
  );
}
