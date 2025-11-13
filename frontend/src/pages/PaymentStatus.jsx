import React, { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { webpayCommit } from '../services/api';

export default function PaymentStatus() {
  const [search] = useSearchParams();
  const navigate = useNavigate();
  const [orderId, setOrderId] = useState('');
  const [token, setToken] = useState('');
  const [result, setResult] = useState(null);

  useEffect(() => {
    const oid = search.get('order_id');
    const t = search.get('token');
    if (oid) setOrderId(oid);
    if (t) setToken(t);
  }, [search]);

  const handleCommit = async (ok) => {
    try {
      const { data } = await webpayCommit(Number(orderId), token, ok);
      setResult(data);
      // opción: redirigir a detalle de orden simple
      setTimeout(() => navigate(`/pago`), 800);
    } catch (e) {
      setResult({ error: e?.response?.data || { message: 'Error' } });
    }
  };

  return (
    <div className="max-w-xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-semibold mb-4">Estado de pago</h1>
      <p className="text-sm text-slate-600 mb-4">Confirma el pago simulado para tu orden.</p>
      <div className="space-y-3 bg-white border border-slate-200 p-4 rounded-lg">
        <input className="w-full border rounded px-3 py-2" placeholder="Order ID" value={orderId} onChange={(e)=>setOrderId(e.target.value)} />
        <input className="w-full border rounded px-3 py-2" placeholder="Token (TBK_SIM_...)" value={token} onChange={(e)=>setToken(e.target.value)} />
        <div className="flex gap-2">
          <button onClick={()=>handleCommit(true)} className="px-4 py-2 bg-indigo-600 text-white rounded">Confirmar pago</button>
          <button onClick={()=>handleCommit(false)} className="px-4 py-2 bg-slate-200 rounded">Fallar pago</button>
        </div>
      </div>
      {result && (
        <pre className="mt-4 bg-slate-900 text-white text-xs p-3 rounded overflow-auto">{JSON.stringify(result, null, 2)}</pre>
      )}
    </div>
  );
}
