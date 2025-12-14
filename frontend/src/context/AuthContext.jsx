import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { getMe, login as loginRequest, register as registerRequest } from "../services/api";
import { useToast } from "./ToastContext";

const STORAGE_KEY = "project-g-session";

const AuthContext = createContext(null);

const getStoredSession = () => {
  if (typeof window === "undefined") return null;
  const rawSession = window.localStorage.getItem(STORAGE_KEY);
  if (!rawSession) return null;
  try {
    return JSON.parse(rawSession);
  } catch (error) {
    console.warn("No se pudo leer la sesión almacenada", error);
    return null;
  }
};

const persistSession = (session) => {
  if (typeof window === "undefined") return;
  if (!session) {
    window.localStorage.removeItem(STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
};

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => getStoredSession()?.user ?? null);
  const [token, setToken] = useState(() => getStoredSession()?.token ?? null);
  const [isAuthenticating, setIsAuthenticating] = useState(false);
  const { addToast } = useToast();

  useEffect(() => {
    if (!user || !token) {
      persistSession(null);
      return;
    }
    persistSession({ user, token });
  }, [user, token]);

  const login = useCallback(async (email, password) => {
    setIsAuthenticating(true);
    try {
      const { data } = await loginRequest({ email, password });
      setUser(data.user);
      setToken(data.token);
      persistSession({ user: data.user, token: data.token });
      addToast(`Bienvenido, ${data.user?.nombre || data.user?.email || "usuario"}`, "success");
      return { success: true };
    } catch (error) {
      console.error("Error al iniciar sesión", error);
      return {
        success: false,
        message: error.response?.data?.message || "No pudimos validar tus credenciales",
      };
    } finally {
      setIsAuthenticating(false);
    }
  }, [addToast]);

  const register = useCallback(async (payload) => {
    setIsAuthenticating(true);
    try {
      const { data } = await registerRequest(payload);
      setUser(data.user);
      setToken(data.token);
      persistSession({ user: data.user, token: data.token });
      addToast("Cuenta creada correctamente", "success");
      return { success: true };
    } catch (error) {
      console.error("Error al registrar usuario", error);
      return {
        success: false,
        message: error.response?.data?.message || "No pudimos crear tu cuenta",
      };
    } finally {
      setIsAuthenticating(false);
    }
  }, [addToast]);

  // Refresca los datos del usuario autenticado (incluye saldo y KYC) sin cerrar sesión
  const refreshCurrentUser = useCallback(async () => {
    if (!token) return null;
    try {
      const { data } = await getMe();
      setUser(data);
      persistSession({ user: data, token });
      return data;
    } catch (error) {
      console.warn("No se pudo refrescar la sesión", error);
      return null;
    }
  }, [token]);

  const logout = useCallback(() => {
    setUser(null);
    setToken(null);
    persistSession(null);
    addToast("Sesión finalizada", "info");
  }, [addToast]);

  const value = useMemo(
    () => ({
      user,
      token,
      isAuthenticating,
      isAuthenticated: Boolean(user && token),
      login,
      logout,
      register,
      refreshCurrentUser,
      refreshUser: refreshCurrentUser,
      setUser,
    }),
    [user, token, isAuthenticating, login, logout, register, refreshCurrentUser]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
