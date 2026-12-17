import axios from "axios";
import { getToken, setToken } from "./tokenStore";
import { refreshToken } from "../../features/auth/services/auth.service";
import { isServerUnreachable, useServerWakeStore } from "../stores/serverWakeStore";

// Stores the SINGLE active refresh promise (or null if idle)
let refreshPromise: Promise<string> | null = null;

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL,
  withCredentials: true,
});

// Server-wake tracking (see shared/stores/serverWakeStore.ts). Registered
// before the 401 interceptor below, so it sees every raw answer and failure.
// Each pass through axios gets a new id, including the 401 retry.
let nextRequestId = 1;
type Tracked = { _wakeId?: number };

api.interceptors.request.use((config) => {
  const id = nextRequestId++;
  (config as Tracked)._wakeId = id;
  useServerWakeStore.getState().requestStarted(id);
  return config;
});

api.interceptors.response.use(
  (response) => {
    const id = (response.config as Tracked)._wakeId;
    if (id) useServerWakeStore.getState().requestEnded(id, "answered");
    return response;
  },
  (error) => {
    const id = (error.config as Tracked | undefined)?._wakeId;
    if (id) {
      const outcome = isServerUnreachable(error)
        ? "unreachable"
        : error.code === "ERR_CANCELED"
          ? "cancelled"
          : "answered"; // a 4xx/500 is still an answer: the server is up
      useServerWakeStore.getState().requestEnded(id, outcome);
    }
    return Promise.reject(error);
  },
);

// Request interceptor — attach token
api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Response interceptor — handle 401 → refresh → retry
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // STEP 1: Guard clause — Ignore errors that are NOT 401s,
    // or requests that were already retried, or auth routes (login/refresh)
    const is401 = error.response?.status === 401;
    const isAuthRoute = originalRequest.url?.includes("/auth/");

    if (!is401 || originalRequest._retry || isAuthRoute) {
      return Promise.reject(error);
    }

    // Mark request so it won't re-enter this interceptor if it fails again
    originalRequest._retry = true;

    try {
      // STEP 2: If NO refresh promise exists, start one and save it to the module variable
      if (!refreshPromise) {
        refreshPromise = refreshToken()
          .then((res) => {
            setToken(res.accessToken);
            return res.accessToken; // Resolves the promise with the token string
          })
          .finally(() => {
            // When finished (success or fail), reset to null so future 401s can refresh again
            refreshPromise = null;
          });
      }

      // STEP 3: Await the shared promise!
      // Request A starts it and awaits it.
      // Request B skips Step 2 and awaits the EXACT SAME promise here.
      const newAccessToken = await refreshPromise;

      // STEP 4: Attach the new token to original headers and retry the original call
      originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
      return api(originalRequest);
    } catch {
      // If the refresh call itself failed (e.g. invalid refresh cookie), log out
      setToken(null);
      return Promise.reject(error);
    }
  },
);

export default api;
