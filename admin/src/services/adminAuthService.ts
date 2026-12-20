import type { AdminUser } from '../types/admin';

const IS_PRODUCTION = import.meta.env.PROD;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const ADMIN_TOKEN_KEY = 'treda_admin_auth_token';
const ADMIN_USER_KEY = 'treda_admin_auth_user';
const FAILED_ATTEMPTS_KEY = 'treda_admin_failed_attempts';
const LOCKOUT_KEY = 'treda_admin_lockout_until';
const CSRF_COOKIE_NAME = 'treda_csrf_token';

const PROD_ADMIN_CONFIG_ERROR =
  'Administrator authentication is not configured for production (VITE_API_BASE_URL is missing). Please contact your system administrator.';

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

let inMemoryAdmin: AdminUser | null = null;
let inMemoryCsrfToken: string | null = null;

export class AdminAuthService {
  private failedAttempts = 0;
  private lockoutUntil = 0;

  constructor() {
    this.failedAttempts = parseInt(sessionStorage.getItem(FAILED_ATTEMPTS_KEY) || '0', 10);
    this.lockoutUntil = parseInt(sessionStorage.getItem(LOCKOUT_KEY) || '0', 10);
  }

  isBackendConfigured(): boolean {
    return Boolean(API_BASE_URL);
  }

  isMockModeAllowed(): boolean {
    return !IS_PRODUCTION && !API_BASE_URL;
  }

  request<T>(endpoint: string, options?: RequestInit): Promise<T>;
  request(endpoint: string, options: RequestInit, format: 'blob'): Promise<Blob>;
  async request<T>(endpoint: string, options: RequestInit = {}, format?: 'blob'): Promise<T | Blob> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };
    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const method = (options.method || 'GET').toUpperCase();
    if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
      const csrf = inMemoryCsrfToken || readCookie(CSRF_COOKIE_NAME);
      if (csrf) {
        headers['X-CSRF-Token'] = csrf;
      }
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      credentials: 'include',
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const msg = errData.detail || errData.message || `Request failed with status ${response.status}`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }
    return format === 'blob' ? response.blob() : response.json();
  }

  async downloadSubmission(path: string, filename: string) {
    const response = await fetch(API_BASE_URL + path, {credentials:'include'});
    if (!response.ok) throw new Error('Submission unavailable. Refresh your class permissions.');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  uploadFormData<T>(
    endpoint: string,
    formData: FormData,
    onProgress?: (percent: number) => void
  ): Promise<T> {
    return new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${API_BASE_URL}${endpoint}`, true);
      xhr.withCredentials = true;

      const csrf = inMemoryCsrfToken || readCookie(CSRF_COOKIE_NAME);
      if (csrf) {
        xhr.setRequestHeader('X-CSRF-Token', csrf);
      }

      if (onProgress) {
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && event.total > 0) {
            onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
          }
        };
      }

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            resolve(JSON.parse(xhr.responseText) as T);
          } catch {
            reject(new Error('Invalid JSON response from server.'));
          }
          return;
        }
        try {
          const errData = JSON.parse(xhr.responseText);
          const msg = errData.detail || errData.message || `Upload failed with status ${xhr.status}`;
          reject(new Error(typeof msg === 'string' ? msg : JSON.stringify(msg)));
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error('Network error occurred during file upload.'));
      xhr.send(formData);
    });
  }

  isLockedOut(): { locked: boolean; remainingSeconds: number } {
    if (API_BASE_URL) {
      return { locked: false, remainingSeconds: 0 };
    }
    const now = Date.now();
    if (this.lockoutUntil > now) {
      const remaining = Math.ceil((this.lockoutUntil - now) / 1000);
      return { locked: true, remainingSeconds: remaining };
    }
    return { locked: false, remainingSeconds: 0 };
  }

  async login(username: string, password: string, captchaToken: string): Promise<AdminUser> {
    if (IS_PRODUCTION && !API_BASE_URL) {
      throw new Error(PROD_ADMIN_CONFIG_ERROR);
    }
    if (!captchaToken) {
      throw new Error('Please complete the administrative CAPTCHA security challenge.');
    }

    if (API_BASE_URL) {
      const res = await this.request<{
        success: boolean;
        user: {
          id: string;
          name: string;
          email: string;
          role: string;
          title?: string;
          department?: string;
          isSuperAdmin?: boolean;
          isFaculty?: boolean;
        };
        csrfToken?: string;
      }>('/api/v1/auth/login/admin', {
        method: 'POST',
        body: JSON.stringify({ username, password, captchaToken, rememberMe: false }),
      });

      if (res.user?.role !== 'admin') {
        throw new Error('Access denied: Administrator privileges required.');
      }

      const adminUser: AdminUser = {
        id: res.user.id,
        name: res.user.name,
        email: res.user.email,
        role: 'admin',
        title: res.user.title || 'Administrator',
        department: res.user.department || 'TREDA Administration',
        isSuperAdmin: Boolean(res.user.isSuperAdmin), isFaculty: Boolean(res.user.isFaculty),
      };
      inMemoryAdmin = adminUser;
      if (res.csrfToken) inMemoryCsrfToken = res.csrfToken;
      return adminUser;
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_ADMIN_CONFIG_ERROR);
    }

    // Local mock mode fallback when VITE_API_BASE_URL is blank
    const lockCheck = this.isLockedOut();
    if (lockCheck.locked) {
      throw new Error(
        `Too many failed attempts. Administrative access temporarily locked. Please wait ${lockCheck.remainingSeconds} seconds.`
      );
    }

    await new Promise((resolve) => setTimeout(resolve, 600));

    const cleanUser = username.trim().toLowerCase();
    const isMasterUser =
      (cleanUser === 'admin' || cleanUser === 'admin@tredabangalore.org' || cleanUser === 'director') &&
      password === 'Admin@Treda2026';
    const isEvaluationUser = cleanUser === 'user123' && password === 'usertest123';

    if (isMasterUser || isEvaluationUser) {
      this.failedAttempts = 0;
      sessionStorage.removeItem(FAILED_ATTEMPTS_KEY);
      sessionStorage.removeItem(LOCKOUT_KEY);

      const adminUser: AdminUser = {
        id: 'adm_super_01',
        name: 'Rev. Fr. Director / Admin',
        email: 'director@tredabangalore.org',
        role: 'admin',
        title: 'Executive Director & Chief Academic Officer',
        department: 'TREDA Central Directorate & Academic Administration',
      };

      sessionStorage.setItem(ADMIN_TOKEN_KEY, `treda_admin_jwt_${Date.now()}_sec`);
      sessionStorage.setItem(ADMIN_USER_KEY, JSON.stringify(adminUser));
      return adminUser;
    }

    this.failedAttempts += 1;
    sessionStorage.setItem(FAILED_ATTEMPTS_KEY, this.failedAttempts.toString());

    if (this.failedAttempts >= 5) {
      this.lockoutUntil = Date.now() + 60 * 1000;
      sessionStorage.setItem(LOCKOUT_KEY, this.lockoutUntil.toString());
      throw new Error('Security Alert: 5 invalid login attempts detected. Console locked for 60 seconds.');
    }

    throw new Error(
      `Invalid Administrator credentials. (${5 - this.failedAttempts} attempts remaining before temporary lockout)`
    );
  }

  async refreshSession(): Promise<AdminUser | null> {
    if (IS_PRODUCTION && !API_BASE_URL) {
      return null;
    }
    if (!API_BASE_URL) {
      return this.getCurrentAdmin();
    }
    const signal = AbortSignal.timeout(15000);
    try {
      const res = await this.request<{
        success: boolean;
        user?: {
          id: string;
          name: string;
          email: string;
          role: string;
          title?: string;
          department?: string;
          isSuperAdmin?: boolean;
          isFaculty?: boolean;
        };
        csrfToken?: string;
      }>('/api/v1/auth/me', { method: 'GET', signal });

      if (res.success && res.user?.role === 'admin') {
        const adminUser: AdminUser = {
          id: res.user.id,
          name: res.user.name,
          email: res.user.email,
          role: 'admin',
          title: res.user.title || 'Administrator',
          department: res.user.department || 'TREDA Administration',
          isSuperAdmin: Boolean(res.user.isSuperAdmin), isFaculty: Boolean(res.user.isFaculty),
        };
        inMemoryAdmin = adminUser;
        if (res.csrfToken) inMemoryCsrfToken = res.csrfToken;
        return adminUser;
      }
      inMemoryAdmin = null;
      return null;
    } catch (error) {
      if (signal.aborted || error instanceof TypeError) throw error;
      inMemoryAdmin = null;
      inMemoryCsrfToken = null;
      return null;
    }
  }

  getCurrentAdmin(): AdminUser | null {
    if (API_BASE_URL || IS_PRODUCTION) {
      return inMemoryAdmin;
    }
    const raw = sessionStorage.getItem(ADMIN_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AdminUser;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    if (API_BASE_URL || IS_PRODUCTION) {
      return !!inMemoryAdmin;
    }
    return !!sessionStorage.getItem(ADMIN_TOKEN_KEY) && !!this.getCurrentAdmin();
  }

  async validateToken(token: string, tokenType: 'activation' | 'password_reset'): Promise<{ valid: boolean; message: string }> {
    if (!API_BASE_URL) {
      throw new Error(PROD_ADMIN_CONFIG_ERROR);
    }
    const params = new URLSearchParams({ token, token_type: tokenType });
    return this.request<{ valid: boolean; message: string }>(`/api/v1/auth/validate-token?${params.toString()}`, {
      method: 'GET',
    });
  }

  async activateAccount(token: string, password: string, confirmPassword: string): Promise<{ success: boolean; message: string }> {
    if (!API_BASE_URL) {
      throw new Error(PROD_ADMIN_CONFIG_ERROR);
    }
    return this.request<{ success: boolean; message: string }>('/api/v1/auth/activate-account', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  }

  async resetPassword(token: string, newPassword: string, confirmPassword: string): Promise<{ success: boolean; message: string }> {
    if (!API_BASE_URL) {
      throw new Error(PROD_ADMIN_CONFIG_ERROR);
    }
    return this.request<{ success: boolean; message: string }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
  }

  async logout(): Promise<void> {
    if (API_BASE_URL) {
      try {
        await this.request('/api/v1/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network errors and clear local memory
      }
      inMemoryAdmin = null;
      inMemoryCsrfToken = null;
      return;
    }
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_USER_KEY);
  }
}

export const adminAuthService = new AdminAuthService();
