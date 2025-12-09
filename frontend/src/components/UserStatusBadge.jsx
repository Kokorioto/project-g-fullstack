import React from "react";
import useUserPresence from "../hooks/useUserPresence";
import { formatLastSeen } from "../utils/formatLastSeen";

// Insignia pequeña para mostrar disponibilidad (sin websockets, con polling liviano)
export default function UserStatusBadge({ userId, className = "", presence = null, polling = true }) {
  const { isLoading, isOnline, lastSeenAt, error } = useUserPresence(userId, {
    enabled: polling,
    initialPresence: presence,
  });

  if (!userId) return null;

  const label = isOnline ? "En línea ahora" : formatLastSeen(lastSeenAt);
  const statusColor = isOnline ? "bg-emerald-500" : "bg-slate-400";
  const wrapperClasses = `inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm ${className}`.trim();

  if (isLoading) {
    return (
      <span className={wrapperClasses}>
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-slate-300" aria-hidden="true" />
        <span className="text-[11px] text-slate-500">Obteniendo estado...</span>
      </span>
    );
  }

  return (
    <span className={wrapperClasses} title={error || label}>
      <span className={`h-2.5 w-2.5 rounded-full ${statusColor}`} aria-hidden="true" />
      <span className="text-[11px]">{label}</span>
    </span>
  );
}
