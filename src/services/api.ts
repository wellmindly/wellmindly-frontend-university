import axios from 'axios';

// Dev builds talk to a local backend unless VITE_API_URL says otherwise, so a fresh
// checkout never signs in against production by accident.
let rawApiUrl: string =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? 'https://api.wellmindly.com/api' : 'http://localhost:5000/api');
if (rawApiUrl.endsWith('/')) rawApiUrl = rawApiUrl.slice(0, -1);
if (!rawApiUrl.endsWith('/api')) rawApiUrl += '/api';

/** Set when an expired or rejected session forces a sign-out, so the sign-in page can say why. */
export const SESSION_EXPIRED_FLAG = 'university_session_expired';
export const SESSION_EXPIRED_MESSAGE = 'Your session expired. Please sign in again.';
export const NETWORK_ERROR_MESSAGE = "We couldn't reach WellMindly. Check your connection and try again.";

export function markSessionExpired(): void {
  try {
    sessionStorage.setItem(SESSION_EXPIRED_FLAG, '1');
  } catch {
    /* storage blocked: the sign-out still happens, just without the message */
  }
}

export function sessionExpiredFlagged(): boolean {
  try {
    return sessionStorage.getItem(SESSION_EXPIRED_FLAG) === '1';
  } catch {
    return false;
  }
}

export function clearSessionExpired(): void {
  try {
    sessionStorage.removeItem(SESSION_EXPIRED_FLAG);
  } catch {
    /* nothing to clear */
  }
}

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
      markSessionExpired();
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
  // No answer at all (offline, blocked by CORS, server unreachable): say so plainly.
  if (isNetworkError(err)) return NETWORK_ERROR_MESSAGE;
  // A server fault: its own text ("Internal server error") helps nobody, so use the page's sentence.
  const status = httpStatus(err);
  if (status !== undefined && status >= 500) return fallback;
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

function httpStatus(err: unknown): number | undefined {
  const status = (err as { response?: { status?: unknown } })?.response?.status;
  return typeof status === 'number' ? status : undefined;
}

/** An axios error that never got an HTTP answer. */
export function isNetworkError(err: unknown): boolean {
  return axios.isAxiosError(err) && !err.response;
}

/**
 * Sign-in errors: "Incorrect…" only for a real 401 (wrong email or password), the plain
 * connection sentence when nothing answered, and the server's own words for the rest
 * (a lockout or a wrong-portal message), except server faults.
 */
export const loginErrorMessage = (err: unknown): string => {
  const status = httpStatus(err);
  if (status === 401) return apiErrorMessage(err, 'Incorrect email or password.');
  // The account exists but is not a university account (the API says "Unauthorized role access").
  if (status === 403) return "This account can't sign in to the University Portal.";
  return apiErrorMessage(err, 'Sign-in is not available right now. Please try again in a few minutes.');
};

export default api;
