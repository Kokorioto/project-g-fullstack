import { createContext, useContext, useState } from 'react';
import React from 'react';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);

  const login = (email, password) => {
    // Simula la autenticación con credenciales predeterminadas
    if (email === 'usuario@correo.com' && password === '123456') {
      const userData = { id: 1, nombre: 'Usuario Demo', email: 'usuario@correo.com' };
      setUser(userData);
      return true;
    }
    return false;
  };

  const logout = () => {
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
