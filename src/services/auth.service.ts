import { apiClient } from '../lib/api-client';
import { closeSharedStreams } from '../lib/useEventStream';
import type { UserRole } from '../types/global.types';

// ── Types ─────────────────────────────────────────────────────

export interface LoginCredentials {
  email: string;
  password: string;
}

export type SignupRole = Exclude<UserRole, 'admin'>;

export interface RegisterData {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role?: SignupRole;
}

export interface AuthApiResponse {
  
  token: string | null;
  id: string;
  name: string;
  email: string;
  role: UserRole;
  pendingApproval?: boolean;
}

// ── Service ───────────────────────────────────────────────────

export const authService = {
  login: async (credentials: LoginCredentials): Promise<AuthApiResponse> => {
    const response = await apiClient.post<AuthApiResponse>('/auth/login', credentials);
    return response.data;
  },

  register: async (data: RegisterData): Promise<AuthApiResponse> => {
    const payload: RegisterData = {
      name: data.name,
      email: data.email,
      password: data.password,
      ...(data.phone?.trim() ? { phone: data.phone.trim() } : {}),
      ...(data.role ? { role: data.role } : {}),
    };
    const response = await apiClient.post<AuthApiResponse>('/auth/register', payload);
    return response.data;
  },

  googleLogin: async (idToken: string): Promise<AuthApiResponse> => {
    const response = await apiClient.post<AuthApiResponse>('/auth/google', { idToken });
    return response.data;
  },

  logout: () => {
    localStorage.removeItem('swiftdrop_token');
    localStorage.removeItem('swiftdrop_user');
    // Drop live streams opened with the old token right away instead of after their grace period.
    closeSharedStreams();
  },

};
