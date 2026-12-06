
import axios from 'axios';
import { API_BASE_URL } from '../utils/constants';
import { endSessionAndSignIn, ensureFreshToken, TOKEN_KEY } from './session';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

const AUTH_PATHS = ['/auth/login', '/auth/register', '/auth/google', '/auth/refresh'];
const isAuthCall = (url: string | undefined) => AUTH_PATHS.some((path) => (url ?? '').includes(path));

apiClient.interceptors.request.use(async (config) => {
  // D25: renew a token that is about to expire before using it.
  if (!isAuthCall(config.url)) await ensureFreshToken();
  const token = localStorage.getItem(TOKEN_KEY);

  if (token) {
    config.headers['Authorization'] = `Bearer ${token}`;
  }

  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isAxiosError(error) && error.response?.status === 401 && !isAuthCall(error.config?.url)) {
      // The token expired or was revoked (account deactivated, role changed): sign in again.
      endSessionAndSignIn();
    }
    return Promise.reject(error);
  },
);
