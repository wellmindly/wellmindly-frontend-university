import axios from 'axios';

// Dev builds talk to a local backend unless VITE_API_URL says otherwise, so a fresh
// checkout never signs in against production by accident.
let rawApiUrl: string =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://api.wellmindly.com/api' : 'http://localhost:5000/api');
if (rawApiUrl.endsWith('/')) rawApiUrl = rawApiUrl.slice(0, -1);
if (!rawApiUrl.endsWith('/api')) rawApiUrl += '/api';

const api = axios.create({
  baseURL: rawApiUrl,
});

api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

/**
 * A 401 on an authenticated call means the stored session is no longer valid
 * (token expired mid-session, revoked, or the signing secret rotated). The
 * AuthContext only checks expiry on first load, so without this the dashboard
 * kept rendering with a "Token has expired" error banner and no way forward
 * except finding the logout icon. Clear the session and return to sign-in.
 * `/auth/*` calls are excluded: a 401 there is a wrong password, which the
 * login form reports itself.
 */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url: string = error?.config?.url ?? '';
    const sentToken = !!error?.config?.headers?.Authorization;
    if (status === 401 && sentToken && !url.startsWith('/auth/')) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      if (window.location.pathname !== '/login') {
        window.location.replace('/login');
      }
    }
    return Promise.reject(error);
  }
);

/**
 * Pull a displayable string out of an axios error. The API answers in two shapes:
 * the v1 routes and the global error handler send `{ error: { code, message } }`,
 * the older routes send `{ error: "text" }`. Rendering the object form directly
 * makes React throw "Objects are not valid as a React child".
 */
export const apiErrorMessage = (err: unknown, fallback: string): string => {
  const payload = (err as { response?: { data?: { error?: unknown; message?: unknown } } })?.response?.data;
  const error = payload?.error;

  if (typeof error === 'string' && error.trim()) return error;
  if (error && typeof error === 'object') {
    const message = (error as { message?: unknown }).message;
    if (typeof message === 'string' && message.trim()) return message;
  }
  if (typeof payload?.message === 'string' && payload.message.trim()) return payload.message;

  return fallback;
};

export default api;
