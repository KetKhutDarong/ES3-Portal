import React, { createContext, useContext, useState, useEffect } from 'react';
import { api } from '../services/api.js';

const AuthContext = createContext(undefined);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('sams_auth_token'));
  const [isLoading, setIsLoading] = useState(true);
  const [language, setLanguageState] = useState(localStorage.getItem('sams_lang') || 'en');
  const [toasts, setToasts] = useState([]);

  const showToast = (message, type = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      removeToast(id);
    }, 4500);
  };

  const removeToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const setLanguage = (lang) => {
    setLanguageState(lang);
    localStorage.setItem('sams_lang', lang);
  };

  const login = (newToken, newUser) => {
    localStorage.setItem('sams_auth_token', newToken);
    setToken(newToken);
    setUser(newUser);
    const displayName = newUser.nameEnglish || newUser.name || 'User';
    showToast(`Welcome back, ${displayName}!`, 'success');
  };

  const logout = () => {
    localStorage.removeItem('sams_auth_token');
    setToken(null);
    setUser(null);
    showToast('Signed out successfully.', 'info');
  };

  const refreshUser = async () => {
    if (!localStorage.getItem('sams_auth_token')) {
      setUser(null);
      setIsLoading(false);
      return;
    }
    try {
      const res = await api.getCurrentUser();
      const retrievedUser = res.data?.user || res.user;
      if (res.success && retrievedUser) {
        setUser(retrievedUser);
      }
    } catch (err) {
      console.warn('Session expired or invalid:', err);
      logout();
    } finally {
      setIsLoading(false);
    }
  };

  const quickDemoLogin = async (role) => {
    try {
      setIsLoading(true);
      const identifier =
        role === 'CLASS_MONITOR' ? 'monitor@university.edu' : 'dara.student@university.edu';
      const password = role === 'CLASS_MONITOR' ? 'Monitor123!' : 'Student123!';
      const res = await api.login(identifier, password);
      const token = res.data?.token || res.token;
      const user = res.data?.user || res.user;
      if (res.success && token && user) {
        login(token, user);
      }
    } catch (err) {
      showToast(err.message || 'Demo login failed.', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        language,
        setLanguage,
        login,
        logout,
        refreshUser,
        toasts,
        showToast,
        removeToast,
        quickDemoLogin,
      }}
    >
      {children}
      {/* Global Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-lg border text-xs font-medium shadow-md transition-all flex items-start justify-between gap-3 ${
              toast.type === 'success'
                ? 'bg-[#17324D] border-slate-700 text-white'
                : toast.type === 'error'
                ? 'bg-[#C24141] border-rose-800 text-white'
                : 'bg-[#17324D] border-slate-700 text-slate-100'
            }`}
          >
            <div className="flex-1 leading-snug">{toast.message}</div>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-300 hover:text-white shrink-0 cursor-pointer"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
