import React, { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { getMe, getMyVerificationStatus, requestVerification } from "../services/api";

const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const initialForm = { fullName: "", idNumber: "", documentPreview: "", documentData: "", notes: "" };

const STATUS_STYLES = {
  none: { badge: "bg-slate-200 text-slate-600", label: "Sin solicitud" },
  pending: { badge: "bg-amber-100 text-amber-700", label: "Pendiente" },
  approved: { badge: "bg-emerald-100 text-emerald-700", label: "Aprobada" },
  rejected: { badge: "bg-red-100 text-red-700", label: "Rechazada" },
};

export default function Perfil() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [profile, setProfile] = useState(null);
  const [verification, setVerification] = useState({ status: "none" });
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let isActive = true;
    (async () => {
      try {
        const [{ data: userData }, { data: verificationData }] = await Promise.all([getMe(), getMyVerificationStatus()]);
        if (!isActive) return;
        setProfile(userData);
        setVerification(verificationData);
        setForm((prev) => ({ ...prev, fullName: userData?.nombre || "" }));
      } catch {
        if (isActive) setError("No se pudo cargar el perfil");
      } finally {
        if (isActive) setLoading(false);
      }
    })();
    return () => {
      isActive = false;
    };
  }, []);

  useEffect(
    () => () => {
      if (form.documentPreview) URL.revokeObjectURL(form.documentPreview);
    },
    [form.documentPreview]
  );

  const handleFileChange = (event) => {
    const file = event.target.files?.[0];
    if (form.documentPreview) URL.revokeObjectURL(form.documentPreview);
    if (!file) return setForm((p) => ({ ...p, documentPreview: "", documentData: "" }));
    if (!ACCEPTED_TYPES.includes(file.type)) {
      addToast("Formato no permitido. Usa imagen JPG/PNG/WebP o PDF.", "error");
      return setForm((p) => ({ ...p, documentPreview: "", documentData: "" }));
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      addToast("El archivo supera los 5 MB permitidos.", "error");
      return setForm((p) => ({ ...p, documentPreview: "", documentData: "" }));
    }
    const reader = new FileReader();
    reader.onload = () =>
      setForm((p) => ({ ...p, documentPreview: URL.createObjectURL(file), documentData: reader.result?.toString() || "" }));
    reader.onerror = () => addToast("No pudimos leer el documento", "error");
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.fullName || !form.idNumber) return addToast("Completa nombre e identificacion", "error");
    if (!form.documentData) return addToast("Adjunta el documento de identidad", "error");
    setSubmitting(true);
    try {
      await requestVerification({
        fullName: form.fullName,
        idNumber: form.idNumber,
        documentUrl: form.documentData,
        notes: form.notes,
      });
      addToast("Solicitud enviada", "success");
      setForm({ ...initialForm, fullName: profile?.nombre || "" });
      const { data } = await getMyVerificationStatus();
      setVerification(data || { status: "pending" });
    } catch (err) {
      addToast(err?.response?.data?.message || "No se pudo enviar la solicitud", "error");
    } finally {
      setSubmitting(false);
    }
  };

  if (!user) return <div className="p-6">Inicia sesion para ver tu perfil.</div>;
  if (loading) return <div className="p-6">Cargando informacion...</div>;
  if (error) return <div className="p-6 text-red-600">{error}</div>;

  const statusMeta = STATUS_STYLES[verification.status || "none"] || STATUS_STYLES.none;

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-8">
      <header>
        <h1 className="text-3xl font-semibold text-slate-900">Mi perfil</h1>
        <p className="text-sm text-slate-500">Controla tu informacion y la verificacion KYC.</p>
      </header>

      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Informacion de la cuenta</h2>
          <div className="space-y-3 text-sm text-slate-700">
            <p><span className="font-medium text-slate-500">Nombre:</span> {profile?.nombre || "-"}</p>
            <p><span className="font-medium text-slate-500">Correo:</span> {profile?.email}</p>
            <p><span className="font-medium text-slate-500">Usuario:</span> {profile?.username || "-"}</p>
            <p><span className="font-medium text-slate-500">Rol:</span> {profile?.role}</p>
            <p><span className="font-medium text-slate-500">Verificado:</span> {profile?.isVerified ? "Si" : "No"}</p>
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
          <h2 className="text-xl font-semibold text-slate-900 mb-4">Estado de verificacion</h2>
          <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${statusMeta.badge}`}>
            {statusMeta.label}
          </span>
          <p className="text-xs text-slate-500 mt-2">Ultima actualizacion: {verification.createdAt ? new Date(verification.createdAt).toLocaleString() : "-"}</p>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm p-6">
        <h2 className="text-xl font-semibold text-slate-900 mb-4">Solicitar verificacion KYC</h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700">Nombre completo</label>
              <input type="text" value={form.fullName} onChange={(e) => setForm((p) => ({ ...p, fullName: e.target.value }))} required className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700">Documento de identidad</label>
              <input type="text" value={form.idNumber} onChange={(e) => setForm((p) => ({ ...p, idNumber: e.target.value }))} required className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Notas adicionales</label>
            <textarea rows={3} value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700">Documento de identidad (imagen o PDF)</label>
            <input type="file" accept={ACCEPTED_TYPES.join(",")} onChange={handleFileChange} className="mt-1 block w-full text-sm text-slate-600" />
            {form.documentPreview && <img src={form.documentPreview} alt="Documento" className="mt-3 h-40 border rounded object-cover" />}
          </div>
          <button type="submit" disabled={submitting} className="px-5 py-3 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-60">
            {submitting ? "Enviando..." : "Enviar solicitud"}
          </button>
        </form>
      </section>
    </div>
  );
}
