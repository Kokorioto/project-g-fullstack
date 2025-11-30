import React, { useEffect, useMemo, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  adminApproveVerification,
  adminCreateUser,
  adminDeleteUser,
  adminListUsers,
  adminListVerifications,
  adminRejectVerification,
  adminUpdateUser,
} from "../services/api";
import PlatformFinancePanel from "../components/admin/PlatformFinancePanel";

const ROLE_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "user", label: "Usuarios" },
  { value: "moderator", label: "Soporte" },
  { value: "admin", label: "Administradores" },
];

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "active", label: "Activos" },
  { value: "suspended", label: "Suspendidos" },
];

const formatDate = (value) => (value ? new Date(value).toLocaleString() : "-");

const initialCreateForm = {
  nombre: "",
  email: "",
  password: "",
  role: "user",
  status: "active",
  isVerified: false,
  isSuperadmin: false,
};

export default function AdminPanel() {
  const { user, logout } = useAuth();
  const { addToast } = useToast();

  const handleAuthError = (err) => {
    const code = err?.response?.status;
    if (code === 401 || code === 403) {
      addToast("Sesión expirada o sin permisos. Vuelve a iniciar sesión.", "warning");
      logout();
      setTimeout(() => {
        window.location.href = "/login";
      }, 100);
      return true;
    }
    return false;
  };

  const [pending, setPending] = useState([]);
  const [users, setUsers] = useState([]);
  const [usersMeta, setUsersMeta] = useState({ page: 1, totalPages: 1, totalItems: 0 });
  const [filters, setFilters] = useState({ search: "", role: "", status: "", page: 1 });
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [loadingVerifications, setLoadingVerifications] = useState(true);
  const [error, setError] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [activeTab, setActiveTab] = useState("users");

  const canManage = useMemo(() => user && (user.role === "admin" || user.isSuperadmin), [user]);

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    (async () => {
      setLoadingUsers(true);
      try {
        const { data } = await adminListUsers({
          search: filters.search || undefined,
          role: filters.role || undefined,
          status: filters.status || undefined,
          page: filters.page,
        });
        if (!active) return;
        setUsers(data.items || []);
        setUsersMeta(data.meta || { page: 1, totalPages: 1, totalItems: 0 });
      } catch (err) {
        if (handleAuthError(err)) return;
        if (active) setError("No se pudo cargar usuarios");
      } finally {
        if (active) setLoadingUsers(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canManage, filters]);

  useEffect(() => {
    if (!canManage) return;
    let active = true;
    (async () => {
      setLoadingVerifications(true);
      try {
        const { data } = await adminListVerifications();
        if (active) setPending(data || []);
      } catch (err) {
        if (handleAuthError(err)) return;
        if (active) setError("No se pudo cargar verificaciones");
      } finally {
        if (active) setLoadingVerifications(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [canManage]);

  if (!canManage) return <div className="p-6">No autorizado.</div>;

  const refreshUsers = (overrides = {}) => setFilters((prev) => ({ ...prev, ...overrides }));

  const handleCreateUser = async (event) => {
    event.preventDefault();
    setSubmittingCreate(true);
    try {
      const { data } = await adminCreateUser(createForm);
      addToast("Usuario creado", "success");
      setUsers((prev) => [data, ...prev]);
      setShowCreate(false);
      setCreateForm(initialCreateForm);
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo crear usuario", "error");
    } finally {
      setSubmittingCreate(false);
    }
  };

  const handleRoleUpdate = async (id, role) => {
    try {
      const { data } = await adminUpdateUser(id, { role });
      setUsers((prev) => prev.map((u) => (u.id === id ? data : u)));
      addToast("Rol actualizado", "success");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo actualizar rol", "error");
    }
  };

  const handleStatusUpdate = async (id, status) => {
    try {
      const { data } = await adminUpdateUser(id, { status });
      setUsers((prev) => prev.map((u) => (u.id === id ? data : u)));
      addToast("Estado actualizado", "success");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo actualizar estado", "error");
    }
  };

  const handleVerificationToggle = async (id, value) => {
    try {
      const { data } = await adminUpdateUser(id, { isVerified: value });
      setUsers((prev) => prev.map((u) => (u.id === id ? data : u)));
      addToast(value ? "Cuenta verificada" : "Verificacion retirada", "success");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo actualizar verificacion", "error");
    }
  };

  const handleResetPassword = async (id) => {
    try {
      const { data } = await adminUpdateUser(id, { resetPassword: true });
      const pass = data?.temporaryPassword;
      if (pass) addToast(`Nueva contrasena temporal: ${pass}`, "info");
      setUsers((prev) => prev.map((u) => (u.id === id ? data : u)));
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo reiniciar contrasena", "error");
    }
  };

  const handleDeleteUser = async (id) => {
    if (!window.confirm("Esta accion suspendera y anonimizara la cuenta. Continuar?")) return;
    try {
      await adminDeleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      addToast("Cuenta suspendida", "info");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo suspender la cuenta", "error");
    }
  };

  const handleApprove = async (id) => {
    try {
      await adminApproveVerification(id);
      setPending((prev) => prev.filter((v) => v.id !== id));
      addToast("Solicitud aprobada", "success");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo aprobar la solicitud", "error");
    }
  };

  const handleReject = async (id) => {
    try {
      await adminRejectVerification(id);
      setPending((prev) => prev.filter((v) => v.id !== id));
      addToast("Solicitud rechazada", "info");
    } catch (err) {
      if (!handleAuthError(err)) addToast(err?.response?.data?.message || "No se pudo rechazar la solicitud", "error");
    }
  };

  const handleSearchSubmit = (event) => {
    event.preventDefault();
    refreshUsers({ page: 1 });
  };

  const handlePageChange = (delta) => {
    const nextPage = filters.page + delta;
    if (nextPage < 1 || nextPage > usersMeta.totalPages) return;
    refreshUsers({ page: nextPage });
  };

  const renderStatusBadge = (status) =>
    status === "suspended" ? (
      <span className="inline-flex px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700">Suspendido</span>
    ) : (
      <span className="inline-flex px-2 py-0.5 text-xs rounded-full bg-emerald-100 text-emerald-700">Activo</span>
    );

  return (
    <div className="max-w-6xl mx-auto py-10 px-4 space-y-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold text-slate-900">Panel de administracion</h1>
        <p className="text-sm text-slate-500">Controla la verificacion KYC y gestiona roles, estados y accesos.</p>
      </header>

      <div className="flex gap-2">
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            activeTab === "users" ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
          onClick={() => setActiveTab("users")}
        >
          Usuarios y verificaciones
        </button>
        <button
          type="button"
          className={`rounded-lg px-4 py-2 text-sm font-semibold ${
            activeTab === "platform_finance"
              ? "bg-slate-900 text-white"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200"
          }`}
          onClick={() => setActiveTab("platform_finance")}
        >
          Finanzas de la plataforma
        </button>
      </div>

      {error && <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      {activeTab === "platform_finance" && <PlatformFinancePanel />}

      {activeTab === "users" && (
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div className="border-b border-slate-100 px-6 py-4 flex items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Usuarios</h2>
            <p className="text-sm text-slate-500">Gestiona roles, estados y accesos.</p>
          </div>
          <button type="button" onClick={() => setShowCreate((p) => !p)} className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500">
            {showCreate ? "Cerrar" : "Nuevo usuario"}
          </button>
        </div>

        {showCreate && (
          <form onSubmit={handleCreateUser} className="px-6 py-4 border-b border-slate-100 bg-slate-50/60">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-medium text-slate-600">Nombre</label>
                <input type="text" value={createForm.nombre} onChange={(e) => setCreateForm((p) => ({ ...p, nombre: e.target.value }))} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Correo</label>
                <input type="email" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Contrasena temporal</label>
                <input type="text" value={createForm.password} onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} required minLength={10} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Rol</label>
                <select value={createForm.role} onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="user">Usuario</option>
                  <option value="moderator">Soporte</option>
                  {user.isSuperadmin ? <option value="admin">Administrador</option> : null}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-600">Estado</label>
                <select value={createForm.status} onChange={(e) => setCreateForm((p) => ({ ...p, status: e.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                  <option value="active">Activo</option>
                  <option value="suspended">Suspendido</option>
                </select>
              </div>
              {user.isSuperadmin && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                  <input type="checkbox" checked={createForm.isSuperadmin} onChange={(e) => setCreateForm((p) => ({ ...p, isSuperadmin: e.target.checked }))} className="rounded border-slate-300" />
                  Superadmin
                </label>
              )}
              <label className="flex items-center gap-2 text-xs font-medium text-slate-600">
                <input type="checkbox" checked={createForm.isVerified} onChange={(e) => setCreateForm((p) => ({ ...p, isVerified: e.target.checked }))} className="rounded border-slate-300" />
                Verificar cuenta al crear
              </label>
            </div>
            <div className="mt-4 flex justify-end">
              <button type="submit" disabled={submittingCreate} className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-60">
                {submittingCreate ? "Creando..." : "Crear"}
              </button>
            </div>
          </form>
        )}

        <div className="px-6 py-4 border-b border-slate-100 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <form onSubmit={handleSearchSubmit} className="flex flex-1 gap-2 max-w-3xl">
            <input type="text" placeholder="Buscar por nombre, usuario o correo" value={filters.search} onChange={(e) => setFilters((p) => ({ ...p, search: e.target.value, page: 1 }))} className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500" />
            <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-700">Buscar</button>
          </form>
          <div className="flex gap-2">
            <select value={filters.role} onChange={(e) => setFilters((p) => ({ ...p, role: e.target.value, page: 1 }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
              {ROLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select value={filters.status} onChange={(e) => setFilters((p) => ({ ...p, status: e.target.value, page: 1 }))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
              {STATUS_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-sm text-slate-700">
            <thead>
              <tr className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                <th className="px-6 py-3">Nombre</th>
                <th className="px-6 py-3">Correo</th>
                <th className="px-6 py-3">Rol</th>
                <th className="px-6 py-3">Estado</th>
                <th className="px-6 py-3">Verificacion</th>
                <th className="px-6 py-3">Registro</th>
                <th className="px-6 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loadingUsers ? (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-slate-500">Cargando usuarios...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={7} className="px-6 py-10 text-center text-slate-500">No encontramos usuarios con los filtros actuales.</td></tr>
              ) : (
                users.map((row) => (
                  <tr key={row.id} className="border-t border-slate-100">
                    <td className="px-6 py-3">
                      <div className="font-medium text-slate-900">{row.nombre || "-"}</div>
                      <div className="text-xs text-slate-500">{row.username}</div>
                      {row.is_superadmin ? (
                        <span className="mt-1 inline-flex px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-600">Superadmin</span>
                      ) : null}
                    </td>
                    <td className="px-6 py-3">{row.email}</td>
                    <td className="px-6 py-3">
                      <select value={row.role} onChange={(e) => handleRoleUpdate(row.id, e.target.value)} className="rounded-md border border-slate-200 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                        <option value="user">Usuario</option>
                        <option value="moderator">Soporte</option>
                        {(user.isSuperadmin || row.role === "admin") && <option value="admin">Administrador</option>}
                      </select>
                    </td>
                    <td className="px-6 py-3">
                      <div className="flex items-center gap-2">
                        {renderStatusBadge(row.status)}
                        <select value={row.status} onChange={(e) => handleStatusUpdate(row.id, e.target.value)} className="rounded-md border border-slate-200 px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500">
                          <option value="active">Activo</option>
                          <option value="suspended">Suspendido</option>
                        </select>
                      </div>
                    </td>
                    <td className="px-6 py-3">
                      <button type="button" onClick={() => handleVerificationToggle(row.id, !row.is_verified)} className={`rounded-full px-3 py-1 text-xs font-semibold ${row.is_verified ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}>
                        {row.is_verified ? "Verificado" : "Pendiente"}
                      </button>
                    </td>
                    <td className="px-6 py-3 text-xs text-slate-500">{formatDate(row.created_at)}</td>
                    <td className="px-6 py-3">
                      <div className="flex justify-end gap-2">
                        <button type="button" onClick={() => handleResetPassword(row.id)} className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100">Reset pass</button>
                        <button type="button" onClick={() => handleDeleteUser(row.id)} className="rounded-lg border border-red-200 px-3 py-1 text-xs font-medium text-red-600 hover:bg-red-50">Suspender</button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 px-6 py-3 text-sm text-slate-500">
          <div>Mostrando pagina {usersMeta.page} de {usersMeta.totalPages} • {usersMeta.totalItems} usuarios</div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => handlePageChange(-1)} disabled={usersMeta.page <= 1} className="rounded-lg border border-slate-200 px-3 py-1 text-sm text-slate-600 disabled:opacity-40">Anterior</button>
            <button type="button" onClick={() => handlePageChange(1)} disabled={usersMeta.page >= usersMeta.totalPages} className="rounded-lg border border-slate-200 px-3 py-1 text-sm text-slate-600 disabled:opacity-40">Siguiente</button>
          </div>
        </div>
      </section>
      )}

      {activeTab === "users" && (
      <section className="bg-white border border-slate-200 rounded-2xl shadow-sm">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h2 className="text-xl font-semibold text-slate-900">Verificaciones pendientes</h2>
            <p className="text-sm text-slate-500">Revisa documentacion KYC y toma accion.</p>
          </div>
          <span className="text-sm font-medium text-slate-500">{pending.length} registro(s)</span>
        </div>
        <div className="px-6 py-4 space-y-3">
          {loadingVerifications ? (
            <div className="text-sm text-slate-500">Cargando verificaciones...</div>
          ) : pending.length === 0 ? (
            <div className="text-sm text-slate-500">Sin solicitudes pendientes.</div>
          ) : (
            pending.map((item) => {
              const payload = item.payload || {};
              return (
                <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{payload.fullName || item.email}</p>
                    <p className="text-xs text-slate-500">Documento: {payload.idNumber || "-"}</p>
                    <p className="text-xs text-slate-400">Solicitado el {formatDate(item.created_at)}</p>
                  </div>
                  <div className="flex gap-2">
                    {payload.documentUrl ? (
                      <a href={payload.documentUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-white">Ver documento</a>
                    ) : null}
                    <button type="button" onClick={() => handleApprove(item.id)} className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white hover:bg-emerald-500">Aprobar</button>
                    <button type="button" onClick={() => handleReject(item.id)} className="rounded-lg bg-red-600 px-3 py-1 text-xs font-medium text-white hover:bg-red-500">Rechazar</button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>
      )}
    </div>
  );
}
