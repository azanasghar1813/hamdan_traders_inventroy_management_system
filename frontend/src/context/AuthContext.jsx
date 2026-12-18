/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useState, useEffect, useCallback } from 'react';
import api from '../services/api';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(() => {
    try {
      const storedUserInfo = localStorage.getItem('userInfo');
      if (storedUserInfo) {
        const parsed = JSON.parse(storedUserInfo);
        if (parsed?.token) {
          api.defaults.headers.common['Authorization'] = `Bearer ${parsed.token}`;
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error parsing stored userInfo:', e);
      localStorage.removeItem('userInfo');
    }
    return null;
  });

  const [loading] = useState(false);

  const logout = useCallback(() => {
    localStorage.removeItem('userInfo');
    delete api.defaults.headers.common['Authorization'];
    setUser(null);
  }, []);

  useEffect(() => {
    const verifyUser = async () => {
      const storedUserInfo = localStorage.getItem('userInfo');
      if (storedUserInfo) {
        try {
          const parsed = JSON.parse(storedUserInfo);
          if (parsed?.token) {
            api.defaults.headers.common['Authorization'] = `Bearer ${parsed.token}`;
            const { data } = await api.get('/auth/me');
            setUser({ ...data.data, token: parsed.token });
          }
        } catch (error) {
          if (error.response?.status === 401) {
            console.error("Session expired or token invalid");
            logout();
          } else {
            console.warn("Could not verify auth with server, keeping cached session:", error.message);
          }
        }
      }
    };

    verifyUser();
  }, [logout]);

  const saveSession = useCallback((userData) => {
    const userInfo = {
      _id: userData._id,
      name: userData.name,
      email: userData.email,
      role: userData.role,
      token: userData.token
    };

    localStorage.setItem('userInfo', JSON.stringify(userInfo));
    api.defaults.headers.common['Authorization'] = `Bearer ${userData.token}`;
    setUser(userInfo);
  }, []);

  const login = async (email, password) => {
    try {
      const { data } = await api.post('/auth/login', { email, password });
      saveSession(data.data);
      return { success: true };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || 'Login failed' };
    }
  };

  const loginWithPin = async (pin) => {
    try {
      const { data } = await api.post('/auth/pin-login', { pin });
      saveSession(data.data);
      return { success: true };
    } catch (error) {
      return { success: false, message: error.response?.data?.message || 'Invalid PIN' };
    }
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithPin, logout, loading }}>
      {loading ? (
        <div className="flex h-screen items-center justify-center bg-gray-50">
          <div className="flex flex-col items-center">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin mb-3"></div>
            <p className="text-sm font-semibold text-gray-600">Loading Hamdan Traders...</p>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
};
