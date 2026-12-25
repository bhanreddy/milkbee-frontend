import React, { createContext, useContext, useState, useEffect } from 'react';
import { AppState } from 'react-native';
import { api, setSession, getAuthToken, subscribeToSessionExpiry } from '../api/client';
import { stopSharing } from '../utils/courierLocation';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [member, setMember] = useState(null);
  const [token, setToken] = useState(null);
  const [authStatus, setAuthStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => subscribeToSessionExpiry(() => {
    setMember(null);
    setToken(null);
    void stopSharing().catch(() => {});
  }), []);

  async function refreshUser() {
    try {
      const data = await api.getMe();
      setMember(data);
      setToken(await getAuthToken());
    } catch (error) {
      if (error.status === 401) {
        await stopSharing().catch(() => {});
        await setSession(null);
        setMember(null);
        setToken(null);
      } else {
        console.warn('Could not refresh your account:', error.message);
        return false;
      }
    }
    return true;
  }

  useEffect(() => {
    let disposed = false;
    let retry;
    // A cold start in airplane mode must not grant staff access from cached route data.
    // Restore access on reconnection so the signed-in courier can sync the saved queue.
    async function initialize() {
      retry = undefined;
      const storedToken = await getAuthToken();
      if (disposed) return;
      let offline = false;
      try {
        const status = await api.getAuthStatus();
        if (disposed) return;
        setAuthStatus(status);
        if ((storedToken && storedToken === await getAuthToken()) || status.mode === 'demo') {
          offline = !await refreshUser();
        }
      } catch (error) {
        offline = true;
        console.warn('Could not reach MilkBee:', error.message);
      } finally {
        if (!disposed) {
          setLoading(false);
          if (offline && storedToken) retry = setTimeout(initialize, 15000);
        }
      }
    }
    initialize();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active' && retry) {
        clearTimeout(retry);
        void initialize();
      }
    });
    return () => {
      disposed = true;
      clearTimeout(retry);
      subscription.remove();
    };
  }, []);

  async function accept(data) {
    if (data.session?.access_token) {
      await stopSharing().catch(() => {});
      await setSession(data.session);
      setMember(data);
      setToken(data.session.access_token);
    }
    return data;
  }

  const login = async (email, password) => accept(await api.login({ email, password }));
  const register = async payload => accept(await api.register(payload));

  async function logout() {
    try {
      await stopSharing().catch(() => {});
      await api.logout();
    } finally {
      await setSession(null);
      setMember(null);
      setToken(null);
      if (authStatus?.mode === 'demo') await refreshUser();
    }
  }

  return (
    <AuthContext.Provider value={{
      user: member?.user, profile: member?.profile, coins: member?.coins || 0, token,
      authStatus, loading, isAuthenticated: Boolean(token), canOrder: Boolean(token || authStatus?.mode === 'demo'),
      login, register, logout, refreshUser
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
}
