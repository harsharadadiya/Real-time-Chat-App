// One Axios instance for every REST call:
//  • adds the login token to each request
//  • turns any error into { message, status, fieldErrors }
import axios from 'axios';

const TOKEN_KEY = 'relay_token';

/** Where the server lives. Empty in development (Vite forwards /api and /socket.io). */
export const SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').replace(/\/$/, '');

export const api = axios.create({ baseURL: `${SERVER_URL}/api`, timeout: 30_000 });

export const tokenStore = {
  get() {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set(token) {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage blocked: the session lasts until the tab is closed */
    }
  },
  clear() {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
  },
};

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let onUnauthorized = () => {};
/** AuthContext registers what to do when the server says the login is no longer valid */
export const setUnauthorizedHandler = (handler) => {
  onUnauthorized = handler;
};

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401 && error.config?.headers?.Authorization) onUnauthorized();
    return Promise.reject(toApiError(error));
  }
);

function toApiError(error) {
  if (error.response) {
    const { data, status } = error.response;
    const fieldErrors = {};
    for (const item of data?.errors ?? []) fieldErrors[item.field] = item.message;
    const fallback = status === 429 ? 'Too many requests. Please wait a moment.' : 'Something went wrong. Please try again.';
    return { message: data?.message || fallback, status, code: data?.code, fieldErrors, isApiError: true };
  }
  if (error.code === 'ECONNABORTED') return { message: 'The server took too long to answer. Please try again.', status: 0, fieldErrors: {}, isApiError: true };
  return { message: 'Cannot reach the server. Check your connection or that the API is running.', status: 0, fieldErrors: {}, isApiError: true };
}

export const errorMessage = (error) => error?.message || 'Something went wrong';
