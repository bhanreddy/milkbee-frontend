import React, { createContext, useContext, useState, useEffect } from 'react';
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
      }
    }
  }

  useEffect(() => {
    async function initialize() {
      try {
        const [status, storedToken] = await Promise.all([api.getAuthStatus(), getAuthToken()]);
        setAuthStatus(status);
        if (storedToken || status.mode === 'demo') await refreshUser();
      } catch (error) {
        console.warn('Could not reach MilkBee:', error.message);
      } finally {
        setLoading(false);
      }
    }
    initialize();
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
