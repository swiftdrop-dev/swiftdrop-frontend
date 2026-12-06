import React, { useState, useCallback, useEffect } from 'react';
import { msUntilRenewal, refreshSession, USER_KEY } from '../../../lib/session';
import { AuthContext } from './authContextValue';
import type { User } from '../../../types/global.types';
import { authService, type RegisterData } from '../../../services/auth.service';
import axios from 'axios';




/** Reads and parses the stored user from localStorage on startup. */
function loadStoredUser(): User | null {
  try {
    const token = localStorage.getItem('swiftdrop_token');
    const stored = localStorage.getItem('swiftdrop_user');
    if (!token || !stored) {
      authService.logout();
      return null;
    }
    return JSON.parse(stored) as User;
  } catch {
    authService.logout();
    return null;
  }
}

/** Extracts a human-readable message from an Axios error response. */
function extractErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown } | undefined;
    if (typeof data?.message === 'string' && data.message.trim()) {
      return data.message;
    }
    if (!error.response) {
      return 'Unable to reach the authentication service. Check your connection and try again.';
    }
  }
  return fallback;
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(loadStoredUser);

  // D25: renew the 1-hour token 10 minutes before it expires, for as long as the session is allowed to last.
  // A refused renewal ends the session (refreshSession sends the user to sign in).
  const [renewals, setRenewals] = useState(0);
  useEffect(() => {
    if (!user) return;
    const wait = msUntilRenewal();
    if (wait === null) return;
    const timer = setTimeout(async () => {
      const fresh = await refreshSession();
      if (!fresh) {
        setUser(null);
        return;
      }
      const stored = localStorage.getItem(USER_KEY);
      if (stored) setUser(JSON.parse(stored) as User);
      setRenewals((n) => n + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [user, renewals]);

  // ── Login ─────────────────────────────────────────────────

  const login = useCallback(async (email: string, password: string) => {
    try {
      const data = await authService.login({ email, password });
      if (!data.token) {
        return { success: false, error: 'Sign-in failed. Please try again.' };
      }

      // Build the User object from the API response
      const loggedInUser: User = {
        id: data.id,
        email: data.email,
        name: data.name,
        role: data.role,
      };

      // Persist token and user separately
      localStorage.setItem('swiftdrop_token', data.token);
      localStorage.setItem('swiftdrop_user', JSON.stringify(loggedInUser));
      setUser(loggedInUser);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: extractErrorMessage(error, 'Invalid email or password.'),
      };
    }
  }, []);

  // ── Logout ────────────────────────────────────────────────

  const logout = useCallback(() => {
    authService.logout();
    setUser(null);
  }, []);

  // ── Register ──────────────────────────────────────────────

  const register = useCallback(async (formData: RegisterData) => {
    try {
      const data = await authService.register(formData);

      if (data.pendingApproval || !data.token) {
        // Courier/dispatcher: no session until an admin activates the account.
        return { success: true, pendingApproval: true };
      }

      const newUser: User = {
        id: data.id,
        email: data.email,
        name: data.name,
        role: data.role,
      };

      localStorage.setItem('swiftdrop_token', data.token);
      localStorage.setItem('swiftdrop_user', JSON.stringify(newUser));
      setUser(newUser);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: extractErrorMessage(error, 'Registration failed. Please try again.'),
      };
    }
  }, []);

  // ── Google OAuth Login ────────────────────────────────────

  const googleLogin = useCallback(async (idToken: string) => {
    try {
      const data = await authService.googleLogin(idToken);
      if (!data.token) {
        return { success: false, error: 'Google sign-in failed. Please try again.' };
      }

      const loggedInUser: User = {
        id: data.id,
        email: data.email,
        name: data.name,
        role: data.role,
      };

      localStorage.setItem('swiftdrop_token', data.token);
      localStorage.setItem('swiftdrop_user', JSON.stringify(loggedInUser));
      setUser(loggedInUser);

      return { success: true };
    } catch (_error) {
      return {
        success: false,
        error: extractErrorMessage(_error, 'Google authentication failed. Please try again.'),
      };
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated: !!user, login, googleLogin, logout, register }}>
      {children}
    </AuthContext.Provider>
  );
};
