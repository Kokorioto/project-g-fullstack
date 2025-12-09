import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import apiClient, { getPublicProfile } from '../services/api';
import UserStatusBadge from '../components/UserStatusBadge';

const API_ORIGIN = (() => {
  try {
    return new URL(apiClient.defaults.baseURL || import.meta.env.VITE_API_URL).origin;
  } catch {
    return 'http://localhost:3001';
  }
})();

const resolveImage = (raw, fallbackSeed = 'gaming') => {
  if (!raw) return `https://source.unsplash.com/featured/400x300?${fallbackSeed}`;
  if (raw.startsWith('/uploads')) return `${API_ORIGIN}${raw}`;
  if (raw.startsWith('uploads')) return `${API_ORIGIN}/${raw}`;
  return raw;
};

const renderStars = (score) => {
  const value = Math.max(0, Math.min(5, Math.round(Number(score) || 0)));
  return 'â˜…'.repeat(value) + 'â˜†'.repeat(5 - value);
};

export default function PublicProfile() {
  const { id } = useParams();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await getPublicProfile(id);
        if (active) setProfile(data);
      } catch (err) {
        if (active) {
          setError(err?.response?.data?.message || 'No pudimos cargar este perfil.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [id]);

  const stats = profile?.stats || {};
  const listings = profile?.listings || [];
  const reviews = profile?.reviews || [];
  const user = profile?.user;
  const userId = user?.id || id;
  const formattedJoinDate = useMemo(() => {
    if (!user?.created_at) return '-';
    try {
      return new Date(user.created_at).toLocaleDateString('es-CL', {
        dateStyle: 'long',
      });
    } catch {
      return user.created_at;
    }
  }, [user?.created_at]);

  if (loading) {
    return <div className="max-w-4xl mx-auto py-10 px-4 text-slate-500">Cargando perfil...</div>;
  }
  if (error) {
    return <div className="max-w-4xl mx-auto py-10 px-4 text-rose-600">{error}</div>;
  }
  if (!profile) {
    return <div className="max-w-4xl mx-auto py-10 px-4 text-slate-500">Perfil no encontrado.</div>;
  }

  const avgRating = Number(stats.avg_rating || 0).toFixed(1);

  return (
    <div className="max-w-5xl mx-auto py-10 px-4 space-y-8">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-wider text-slate-400">Perfil pÃºblico</p>
            <h1 className="text-3xl font-bold text-slate-900">
              {user?.nombre || user?.username || user?.id}
            </h1>
            <div className="mt-2">
              {userId && <UserStatusBadge userId={userId} />}
            </div>
            <p className="text-sm text-slate-500">Miembro desde {formattedJoinDate}</p>
          </div>
          <div className="flex gap-6">
            <div className="text-center">
              <p className="text-4xl font-semibold text-amber-500">{avgRating}</p>
              <p className="text-xs tracking-wide text-slate-500 uppercase">Promedio</p>
              <p className="text-[0.7rem] text-slate-400">
                {stats.rating_count || 0} valoraciones
              </p>
            </div>
            <div>
              <p className="text-sm text-slate-500">Ventas completadas</p>
              <p className="text-2xl font-semibold text-slate-900">{stats.total_sales || 0}</p>
              <p className="text-sm text-slate-500 mt-2">Compras completadas</p>
              <p className="text-2xl font-semibold text-slate-900">{stats.total_purchases || 0}</p>
            </div>
          </div>
        </div>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-slate-900">PublicaciÃ³nes activas</h2>
          <span className="text-sm text-slate-500">{listings.length} artÃ­culos</span>
        </div>
        {listings.length === 0 ? (
          <p className="text-slate-500 text-sm">Este usuario no tiene publicaciÃ³nes activas.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {listings.map((listing) => (
              <Link
                key={listing.id}
                to={`/productos/${listing.id}`}
                className="rounded-xl border border-slate-200 p-4 hover:shadow-md transition bg-white flex gap-3"
              >
                <img
                  src={resolveImage(listing.image_url, listing.category)}
                  alt={listing.title}
                  className="h-20 w-20 rounded-lg object-cover border"
                />
                <div className="flex-1">
                  <h3 className="text-sm font-semibold text-slate-900 line-clamp-2">
                    {listing.title}
                  </h3>
                  <p className="text-xs text-slate-500">{listing.category}</p>
                  <p className="mt-2 text-base font-semibold text-indigo-600">
                    {Number(listing.price_clp || 0).toLocaleString('es-CL', {
                      style: 'currency',
                      currency: 'CLP',
                      minimumFractionDigits: 0,
                    })}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-slate-900">ReseÃ±as recientes</h2>
          <span className="text-sm text-slate-500">{reviews.length} comentarios</span>
        </div>
        {reviews.length === 0 ? (
          <p className="text-slate-500 text-sm">AÃºn no hay reseÃ±as visibles.</p>
        ) : (
          <div className="space-y-4">
            {reviews.map((review) => (
              <div
                key={`${review.order_id}-${review.created_at}`}
                className="rounded-xl border border-slate-100 bg-slate-50/60 p-4"
              >
                <div className="flex items-center justify-between text-sm text-slate-600">
                  <span className="font-medium text-slate-800">{review.reviewer_name}</span>
                  <span>{new Date(review.created_at).toLocaleString('es-CL')}</span>
                </div>
                <div className="mt-1 text-amber-500 font-semibold tracking-wide">
                  {renderStars(review.score)}
                </div>
                {review.comment && (
                  <p className="mt-2 text-sm text-slate-700 whitespace-pre-wrap">{review.comment}</p>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
