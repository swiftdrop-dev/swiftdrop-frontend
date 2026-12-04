import { createContext } from 'react';
import type { User } from '../../../types/global.types';
import type { RegisterData } from '../../../services/auth.service';

export interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  googleLogin: (idToken: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  register: (data: RegisterData) => Promise<{ success: boolean; error?: string; pendingApproval?: boolean }>;
}

export const AuthContext = createContext<AuthContextType | null>(null);
