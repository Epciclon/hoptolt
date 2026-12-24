import axios from 'axios';
import { createClient } from '@/utils/supabase/client';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
  paramsSerializer: {
    indexes: null,
  },
});

let isRefreshing = false;
let pendingProactiveRefresh: Promise<string | null> | null = null;
let failedQueue: Array<{
  resolve: (value?: any) => void;
  reject: (reason?: any) => void;
}> = [];

const processQueue = (error: any, token: string | null = null) => {
  failedQueue.forEach((prom) => {
    if (error) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  });
  failedQueue = [];
};

api.interceptors.request.use(async (config) => {
  try {
    const supabase = createClient();
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) {
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (session.expires_at && session.expires_at - nowSeconds < 90) {
        if (!pendingProactiveRefresh) {
          pendingProactiveRefresh = supabase.auth
            .refreshSession()
            .then(({ data: refreshed, error: refreshError }: { data: any; error: any }) => {
              if (!refreshError && refreshed?.session?.access_token) {
                return refreshed.session.access_token;
              }
              return null;
            })
            .catch(() => null)
            .finally(() => {
              pendingProactiveRefresh = null;
            });
        }
        const refreshedToken = await pendingProactiveRefresh;
        if (refreshedToken) {
          config.headers.Authorization = `Bearer ${refreshedToken}`;
          return config;
        }
      }
      config.headers.Authorization = `Bearer ${session.access_token}`;
    } else {
      delete config.headers.Authorization;
    }
  } catch {
    delete config.headers.Authorization;
  }

  if (config.data && config.method === 'put') {
    config.data = structuredClone(config.data);
  }

  return config;
});

async function handleSessionSignOut() {
  try {
    const supabase = createClient();
    await supabase.auth.signOut();
  } catch (err) {
    console.warn('Error al cerrar sesión:', err);
  }
  if (typeof window !== 'undefined') {
    window.location.href = '/login';
  }
}

async function handleRefreshToken(originalRequest: any) {
  if (isRefreshing) {
    return new Promise<string | null>((resolve, reject) => {
      failedQueue.push({ resolve, reject });
    })
      .then((token) => {
        if (typeof token === 'string' && token) {
          originalRequest.headers.Authorization = `Bearer ${token}`;
        }
        return api(originalRequest);
      })
      .catch((err) => {
        throw err;
      });
  }

  originalRequest._retry = true;
  isRefreshing = true;

  try {
    const supabase = createClient();
    const { data, error: refreshError } = await supabase.auth.refreshSession();

    if (!refreshError && data?.session?.access_token) {
      const newToken = data.session.access_token;
      api.defaults.headers.common.Authorization = `Bearer ${newToken}`;
      originalRequest.headers.Authorization = `Bearer ${newToken}`;
      processQueue(null, newToken);
      return api(originalRequest);
    }

    processQueue(refreshError || new Error('Sesión expirada'), null);
    await handleSessionSignOut();
  } catch (refreshErr) {
    processQueue(refreshErr, null);
    await handleSessionSignOut();
  } finally {
    isRefreshing = false;
  }
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const isAuthLoginRequest = typeof originalRequest?.url === 'string' && originalRequest.url.includes('/auth/login');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthLoginRequest) {
      return handleRefreshToken(originalRequest);
    }

    const status = error.response?.status;
    let fallbackMessage = 'Error de conexión. Verifica tu internet e intenta nuevamente.';
    if (error.code === 'ECONNABORTED' || String(error.message || '').toLowerCase().includes('timeout')) {
      fallbackMessage = 'El servidor está tardando en responder. Espera unos segundos e intenta nuevamente.';
    } else if (status === 502 || status === 503 || status === 504) {
      fallbackMessage = 'El servicio no está disponible temporalmente. Intenta nuevamente en unos segundos.';
    }

    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.join(', ') ||
      fallbackMessage;

    const enrichedError = Object.assign(new Error(message), {
      status,
      code: error.code,
      response: error.response,
    });

    throw enrichedError;
  }
);

export default api;
