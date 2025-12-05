import React, { useEffect, useState } from 'react';
import {
  getFinancialProfile,
  updateFinancialProfile,
  listMyPayouts,
  requestPayout,
} from '../services/api';

const initialForm = {
  phone: '',
  address_line: '',
  city: '',
  country: '',
  bank_account_holder: '',
  bank_account_number: '',
  bank_name: '',
  bank_rut: '',
};

export default function Wallet() {
  const [profile, setProfile] = useState(initialForm);
  const [kycStatus, setKycStatus] = useState('not_submitted');
  const [balances, setBalances] = useState({
    released: 0,
    awaiting_release: 0,
    locked: 0,
    withdrawn: 0,
    available: 0,
    withdrawable_balance_clp: 0,
    wallet_balance_clp: 0,
    locked_for_payout_clp: 0,
    currency: 'CLP',
  });
  const [payouts, setPayouts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [payoutAmount, setPayoutAmount] = useState('');
  const [payoutBusy, setPayoutBusy] = useState(false);
  const [error, setError] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [{ data: financial }, { data: payoutList }] = await Promise.all([
        getFinancialProfile(),
        listMyPayouts(),
      ]);
      setProfile({
        phone: financial.profile.phone || '',
        address_line: financial.profile.address_line || '',
        city: financial.profile.city || '',
        country: financial.profile.country || '',
        bank_account_holder: financial.profile.bank_account_holder || '',
        bank_account_number: financial.profile.bank_account_number || '',
        bank_name: financial.profile.bank_name || '',
        bank_rut: financial.profile.bank_rut || '',
      });
      setKycStatus(financial.profile.kyc_status || 'not_submitted');
      setBalances(financial.balances);
      setPayouts(Array.isArray(payoutList) ? payoutList : []);
    } catch (err) {
      setError(err?.response?.data?.message || 'No se pudo cargar la información financiera');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateFinancialProfile(profile);
      await load();
    } catch (err) {
      window.alert(err?.response?.data?.message || 'No se pudieron guardar los datos');
    } finally {
      setSaving(false);
    }
  };

  const submitPayout = async (e) => {
    e.preventDefault();
    if (!payoutAmount) return;
    setPayoutBusy(true);
    try {
      await requestPayout({ amount_clp: Number(payoutAmount) });
      setPayoutAmount('');
      await load();
    } catch (err) {
      window.alert(err?.response?.data?.message || 'No se pudo solicitar el retiro');
    } finally {
      setPayoutBusy(false);
    }
  };

  const formatCLP = (value) =>
    Number(value || 0).toLocaleString('es-CL', {
      style: 'currency',
      currency: 'CLP',
      minimumFractionDigits: 0,
    });

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Finanzas y retiros</h1>
        <p className="text-sm text-slate-500">
          Completa tu información y solicita retiros una vez que los pagos hayan sido liberados.
        </p>
      </div>
      {loading ? (
        <div className="text-slate-500">Cargando…</div>
      ) : error ? (
        <div className="text-rose-600 text-sm">{error}</div>
      ) : (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Saldo disponible</p>
              <p className="text-2xl font-semibold text-slate-900">
                {formatCLP(balances.withdrawable_balance_clp ?? balances.available)}
              </p>
              <p className="text-[11px] text-slate-500">
                Billetera: {formatCLP(balances.wallet_balance_clp ?? 0)} · Bloqueado: {formatCLP(balances.locked_for_payout_clp ?? balances.locked ?? 0)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Pagos liberados</p>
              <p className="text-xl font-semibold text-slate-900">{formatCLP(balances.released)}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase text-slate-500">En revisión</p>
              <p className="text-xl font-semibold text-slate-900">
                {formatCLP(balances.awaiting_release)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase text-slate-500">Retiros en curso</p>
              <p className="text-xl font-semibold text-slate-900">{formatCLP(balances.locked)}</p>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">Datos para retiros</h2>
                <p className="text-xs text-slate-500">
                  Debes completar esta información. El titular debe coincidir con tu nombre.
                </p>
              </div>
              <span
                className={`text-xs font-semibold px-2 py-1 rounded ${
                  kycStatus === 'approved'
                    ? 'bg-emerald-100 text-emerald-700'
                    : kycStatus === 'pending_review'
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                KYC: {kycStatus}
              </span>
            </div>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSave}>
              {[
                { name: 'phone', label: 'Teléfono' },
                { name: 'address_line', label: 'Dirección' },
                { name: 'city', label: 'Ciudad' },
                { name: 'country', label: 'País' },
                { name: 'bank_account_holder', label: 'Titular de cuenta' },
                { name: 'bank_rut', label: 'RUT / ID' },
                { name: 'bank_name', label: 'Banco' },
                { name: 'bank_account_number', label: 'Número de cuenta' },
              ].map((field) => (
                <div key={field.name}>
                  <label className="text-xs font-medium text-slate-600">{field.label}</label>
                  <input
                    type="text"
                    value={profile[field.name] || ''}
                    onChange={(e) => setProfile((prev) => ({ ...prev, [field.name]: e.target.value }))}
                    className="mt-1 w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                </div>
              ))}
              <div className="md:col-span-2 flex justify-end">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center rounded bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'Guardando…' : 'Guardar datos'}
                </button>
              </div>
            </form>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900">Solicitar retiro</h2>
              <span className="text-xs text-slate-500">
                Solo disponible si tu KYC está aprobado y tienes saldo disponible.
              </span>
            </div>
            <form className="flex flex-col gap-3 sm:flex-row" onSubmit={submitPayout}>
              <input
                type="number"
                min="0"
                step="1000"
                className="w-full rounded border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                placeholder="Monto en CLP"
              />
              <button
                type="submit"
                disabled={payoutBusy || balances.available <= 0 || kycStatus !== 'approved'}
                className="inline-flex items-center justify-center rounded bg-emerald-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
              >
                {payoutBusy ? 'Enviando…' : 'Solicitar retiro'}
              </button>
            </form>
            {kycStatus !== 'approved' && (
              <p className="text-xs text-amber-600">
                Necesitas que tu KYC sea aprobado para poder retirar. Un administrador revisará tus datos.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold text-slate-900 mb-3">Historial de retiros</h2>
            {payouts.length === 0 ? (
              <p className="text-sm text-slate-500">Aún no tienes retiros registrados.</p>
            ) : (
              <div className="space-y-2">
                {payouts.map((p) => (
                  <div key={p.id} className="border rounded px-3 py-2 text-sm text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>{formatCLP(p.amount_clp)}</span>
                      <span className="text-xs uppercase font-semibold text-slate-500">{p.status}</span>
                    </div>
                    <div className="text-xs text-slate-400">
                      Solicitado: {new Date(p.created_at).toLocaleString('es-CL')}
                      {p.reviewed_at && ` · Revisado: ${new Date(p.reviewed_at).toLocaleString('es-CL')}`}
                    </div>
                    {p.notes && <div className="text-xs text-slate-500 mt-1">{p.notes}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
