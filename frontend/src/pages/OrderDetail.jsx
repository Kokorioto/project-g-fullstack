import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { listMyOrders, listMySales, confirmOrder, disputeOrder, deliverOrder, createWebpayTransaction, listOrderMessages, sendOrderMessage, markOrderRead } from '../services/api';
import apiClient from '../services/api';
import { useAuth } from '../context/AuthContext';
import { redirectToWebpay } from '../utils/webpay';

export default function OrderDetail() {
  const { id } = useParams();
  const [order, setOrder] = useState(null);
  const [loading, setLoading] = useState(true);
  const [messages, setMessages] = useState([]);
  const [msgText, setMsgText] = useState('');
  const [msgFile, setMsgFile] = useState(null);
  const { user } = useAuth();
  const resolveAmount = () => {
    if (!order) return 0;
    if (order.total_clp != null) return Math.round(Number(order.total_clp));
    if (order.amount_clp != null) return Math.round(Number(order.amount_clp));
    const unit = Number(order.unit_price_clp || order.price_clp || 0);
    const qty = Number(order.quantity || 1);
    return Math.round(unit * qty);
  };

  const load = async () => {
    setLoading(true);
    try {
      const [mine, sales] = await Promise.all([
        listMyOrders().catch(()=>({ data: [] })),
        listMySales().catch(()=>({ data: [] }))
      ]);
      const all = [...(mine.data||[]), ...(sales.data||[])];
      const found = all.find(o => String(o.id) === String(id));
      setOrder(found || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [id]);

  const isBuyer = useMemo(() => user && order && String(order.buyer_id || '') === String(user.id || ''), [user, order]);
  const isSeller = useMemo(() => user && order && String(order.seller_id || '') === String(user.id || ''), [user, order]);

  const loadMessages = async () => {
    if (!id) return;
    try {
      const { data } = await listOrderMessages(id);
      setMessages(data || []);
    } catch {}
  };

  useEffect(() => {
    loadMessages();
    const t = setInterval(loadMessages, 5000);
    return () => clearInterval(t);
  }, [id]);

  useEffect(() => {
    try {
      const base = new URL(apiClient.defaults.baseURL);
      const proto = base.protocol === 'https:' ? 'wss:' : 'ws:';
      const token = (typeof window!=='undefined' && window.localStorage.getItem('project-g-session'))
        ? JSON.parse(window.localStorage.getItem('project-g-session')).token
        : null;
      if (!token) return;
      const ws = new WebSocket(`${proto}//${base.host}/ws?token=${encodeURIComponent(token)}`);
      ws.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data?.type === 'ORDER_MESSAGE' && String(data.order_id) === String(id)) {
            setMessages((prev)=>[...prev, data.message]);
          }
        } catch {}
      };
      return () => ws.close();
    } catch {}
  }, [id]);

  const pay = async () => {
    try {
      const amount = resolveAmount();
      const buyOrder = `PG-${order.id}-${Date.now()}`;
      const sessionId = `${order.id}-${Date.now()}`;
      const headers = { 'Idempotency-Key': `od-${Date.now()}` };
      const { data } = await createWebpayTransaction(
        { order_id: order.id, amount, buyOrder, sessionId },
        headers
      );
      redirectToWebpay(data.url, data.token);
    } catch (error) {
      alert('No se pudo iniciar el pago');
    }
  };
  const confirm = async () => { await confirmOrder(order.id); await load(); };
  const dispute = async () => { const reason = window.prompt('Motivo de disputa:', 'sin_detalle') || 'sin_detalle'; await disputeOrder(order.id, { reason }); await load(); };
  const deliver = async () => { const license = window.prompt('Entrega (licencia/texto/url):', 'XXXX-YYYY'); await deliverOrder(order.id, { license }); await load(); };

  const toNumber = (x) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };
  const fmt = (n) => toNumber(n).toLocaleString('es-CL', { style:'currency', currency:'CLP', minimumFractionDigits:0 });

  if (loading) return <div className="max-w-xl mx-auto py-10 px-4 text-slate-500">Cargando...</div>;
  if (!order) return <div className="max-w-xl mx-auto py-10 px-4 text-slate-500">Orden no encontrada</div>;

  return (
    <div className="max-w-xl mx-auto py-10 px-4">
      <h1 className="text-2xl font-semibold mb-2">Orden #{order.id}</h1>
      <div className="text-slate-600 mb-1">Total: <span className="font-medium">{fmt(order.total_clp || order.amount_clp)}</span></div>
      <div className="text-slate-600 mb-1">Estado: <span className="font-medium">{order.status}</span></div>
      <div className="text-slate-600 mb-4">Tu rol: <span className="font-medium">{isBuyer ? 'Comprador' : isSeller ? 'Vendedor' : 'Participante'}</span></div>
      <div className="flex gap-2">
        {isBuyer && order.status === 'CREATED' && (
          <button className="px-3 py-1 rounded bg-indigo-600 text-white text-sm" onClick={pay}>Pagar</button>
        )}
        {isSeller && order.status === 'PAID_HELD' && (
          <button className="px-3 py-1 rounded bg-slate-800 text-white text-sm" onClick={deliver}>Entregar</button>
        )}
        {isBuyer && order.status === 'DELIVERED_BY_SELLER' && (
          <>
            <button className="px-3 py-1 rounded bg-emerald-600 text-white text-sm" onClick={confirm}>Confirmar recepcion</button>
            <button className="px-3 py-1 rounded bg-amber-600 text-white text-sm" onClick={dispute}>Abrir disputa</button>
          </>
        )}
      </div>

      <div className="mt-8 border border-slate-200 rounded">
        <div className="px-3 py-2 border-b bg-slate-50 text-slate-700 font-medium">Chat de la orden</div>
        <div className="h-64 overflow-y-auto p-3 space-y-3">
          {messages.length === 0 && (
            <div className="text-slate-500 text-sm">Sin mensajes aun.</div>
          )}
          {messages.map(m => {
            const label = (user && String(m.sender_id) === String(user.id)) ? 'Tu' : (m.sender_name || 'Usuario');
            return (
              <div key={m.id} className="text-sm">
                <div className="text-slate-500 text-xs">{new Date(m.created_at).toLocaleString()} - <span className="font-medium text-slate-700">{label}</span></div>
                {m.body && <div className="whitespace-pre-wrap">{m.body}</div>}
                {m.image_url && (
                  <a href={m.image_url} target="_blank" rel="noreferrer" className="inline-block mt-1">
                    <img src={m.image_url} alt="adjunto" className="max-h-40 rounded border" />
                  </a>
                )}
              </div>
            );
          })}
        </div>
        <form className="p-3 border-t space-y-2" onSubmit={async (e)=>{
          e.preventDefault();
          if (!msgText && !msgFile) return;
          await sendOrderMessage(id, { body: msgText, imageFile: msgFile });
          setMsgText(''); setMsgFile(null);
          await loadMessages();
          await markOrderRead(id).catch(()=>{});
        }}>
          <textarea value={msgText} onChange={(e)=>setMsgText(e.target.value)} placeholder="Escribe un mensaje" className="w-full border rounded p-2 text-sm" rows={2} />
          <div className="flex items-center justify-between gap-2">
            <input type="file" accept="image/*" onChange={(e)=> setMsgFile(e.target.files?.[0] || null)} className="text-sm" />
            <button className="px-3 py-1 rounded bg-indigo-600 text-white text-sm" type="submit">Enviar</button>
          </div>
        </form>
        <div className="px-3 pb-3">
          <button className="px-2 py-1 rounded bg-slate-100 text-slate-700 text-xs" onClick={async ()=>{ await markOrderRead(id); await loadMessages(); }}>Marcar como leido</button>
        </div>
      </div>
    </div>
  );
}
