import type {
  AdminLoginCredentials,
  AuthResponse,
  ForgotPasswordPayload,
  RegisterPayload,
  StudentLoginCredentials,
  UserLoginCredentials,
  UserProfile,
  UserRole,
} from '../types/auth';

/**
 * TREDA Educational Portal - Authentication Service
 *
 * Connects to the shared FastAPI backend (/api/v1/auth/*) with HttpOnly cookie sessions
 * and CSRF protection when VITE_API_BASE_URL is configured.
 * Falls back to local mock simulation only when VITE_API_BASE_URL is empty.
 */

const IS_PRODUCTION = import.meta.env.PROD;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
const SESSION_TOKEN_KEY = 'treda_auth_token';
const SESSION_USER_KEY = 'treda_auth_user';
const CSRF_COOKIE_NAME = 'treda_csrf_token';

const PROD_CONFIG_ERROR =
  'Authentication service is not configured for production (VITE_API_BASE_URL is missing). Please contact your system administrator.';

function readCookie(name: string): string | null {
  const match = document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]*)`));
  return match ? decodeURIComponent(match[1]) : null;
}

// In-memory user cache when using HttpOnly cookie sessions (never stored in localStorage)
let inMemoryUser: UserProfile | null = null;
let inMemoryCsrfToken: string | null = null;

// In-memory registered user storage for local mock mode only
const mockRegisteredUsers: Map<string, { user: UserProfile; passwordHash: string }> = new Map([
  [
    'learner@treda.org',
    {
      user: {
        id: 'usr_default_01',
        name: 'Anita Sharma',
        email: 'learner@treda.org',
        username: 'anita_s',
        role: 'user',
        isEmailVerified: true,
      },
      passwordHash: 'Learner@2026',
    },
  ],
]);

class AuthService {
  liveCsrf() { return inMemoryCsrfToken || readCookie(CSRF_COOKIE_NAME) || ''; }

  isBackendConfigured(): boolean {
    return Boolean(API_BASE_URL);
  }

  isMockModeAllowed(): boolean {
    return !IS_PRODUCTION && !API_BASE_URL;
  }

  private ensureBackendOrDevMock(): void {
    if (IS_PRODUCTION && !API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }
  }

  async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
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
      const errorData = await response.json().catch(() => ({}));
      const msg = errorData.detail || errorData.message || `Request failed with status ${response.status}`;
      throw new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
    }

    return response.json();
  }

  async download(endpoint: string): Promise<Blob> {
    const response = await fetch(API_BASE_URL + endpoint, { credentials: 'include' });
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.detail || 'Unable to download the file.');
    }
    return response.blob();
  }

  async loginAdmin(credentials: AdminLoginCredentials): Promise<AuthResponse> {
    this.ensureBackendOrDevMock();
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      const result = await this.request<AuthResponse & { csrfToken?: string }>('/api/v1/auth/login/admin', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (result.user?.role !== 'admin') {
        throw new Error('Access denied: The authenticated account is not provisioned as an Administrator.');
      }
      this.applyBackendSession(result);
      return result;
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }

    await new Promise((resolve) => setTimeout(resolve, 800));
    const sanitizedUser = credentials.username.trim().toLowerCase();
    if (
      ((sanitizedUser === 'admin' || sanitizedUser === 'treda_admin' || sanitizedUser === 'admin@treda.org') &&
        credentials.password === 'Admin@Treda2026') ||
      (sanitizedUser === 'user123' && credentials.password === 'usertest123')
    ) {
      const mockResult: AuthResponse = {
        success: true,
        token: `treda_jwt_admin_${Date.now()}_secure`,
        user: {
          id: 'adm_001_ocd',
          name: 'Rev. Fr. Director / Admin',
          email: 'admin@tredabangalore.org',
          username: sanitizedUser,
          role: 'admin',
          department: 'TREDA Central Administration & Training Directorate',
          isEmailVerified: true,
        },
        message: 'Administrator authentication successful.',
        expiresIn: 3600 * 8,
      };
      this.saveMockSession(mockResult);
      return mockResult;
    }
    throw new Error('Invalid Administrator username or password.');
  }

  async loginUser(credentials: UserLoginCredentials): Promise<AuthResponse> {
    this.ensureBackendOrDevMock();
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      const result = await this.request<AuthResponse & { csrfToken?: string }>('/api/v1/auth/login/user', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      this.applyBackendSession(result);
      return result;
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }

    await new Promise((resolve) => setTimeout(resolve, 800));
    const identifier = credentials.usernameOrEmail.trim().toLowerCase();

    for (const [emailKey, stored] of mockRegisteredUsers.entries()) {
      if (
        (identifier === emailKey.toLowerCase() || identifier === stored.user.username.toLowerCase()) &&
        credentials.password === stored.passwordHash
      ) {
        const mockResult: AuthResponse = {
          success: true,
          token: `treda_jwt_user_${Date.now()}_secure`,
          user: stored.user,
          message: 'User authentication successful.',
          expiresIn: 3600 * 24,
        };
        this.saveMockSession(mockResult);
        return mockResult;
      }
    }

    if (
      ((identifier === 'user' || identifier === 'learner@treda.org' || identifier === 'anita_s') &&
        credentials.password === 'Learner@2026') ||
      (identifier === 'user123' && credentials.password === 'usertest123')
    ) {
      const mockResult: AuthResponse = {
        success: true,
        token: `treda_jwt_user_${Date.now()}_secure`,
        user: {
          id: 'usr_002_blr',
          name: 'Anita Sharma',
          email: 'learner@treda.org',
          username: 'user123',
          role: 'user',
          department: 'Community Mental Health Practitioner & Certified Counsellor',
          isEmailVerified: true,
          phone: '+91 98450 12345',
          dateOfBirth: '1996-08-15',
          address: 'Koramangala 4th Block, Bengaluru, Karnataka 560034',
          qualification: 'BA in Applied Psychology (Bangalore University)',
        },
        message: 'Welcome back to TREDA Educational Portal.',
        expiresIn: 3600 * 24,
      };
      this.saveMockSession(mockResult);
      return mockResult;
    }

    throw new Error('Invalid email/username or password. If you are new, please click "Create an account".');
  }

  async loginStudent(credentials: StudentLoginCredentials): Promise<AuthResponse> {
    this.ensureBackendOrDevMock();
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      const result = await this.request<AuthResponse & { csrfToken?: string }>('/api/v1/auth/login/student', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (result.user?.role !== 'student') {
        throw new Error('Access denied: The authenticated account is not registered as an active student.');
      }
      this.applyBackendSession(result);
      return result;
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }

    await new Promise((resolve) => setTimeout(resolve, 800));
    const idInput = credentials.studentIdOrUsername.trim().toUpperCase();

    if (
      ((idInput === 'STUDENT' || idInput === 'TREDA-STU-2026-08' || idInput === 'STU2026') &&
        credentials.password === 'Student@2026') ||
      (idInput === 'USER123' && credentials.password === 'usertest123')
    ) {
      const mockResult: AuthResponse = {
        success: true,
        token: `treda_jwt_student_${Date.now()}_secure`,
        user: {
          id: 'stu_msw_042',
          name: 'Priya Sharma',
          email: 'priya.sharma@tredabangalore.org',
          username: 'user123',
          studentId: 'MSW-2026-042',
          role: 'student',
          department: 'Department of Social Work',
          programme: 'Master of Social Work (MSW)',
          academicYear: '2025–2027',
          currentSemester: 'Semester 2',
          isEmailVerified: true,
          phone: '+91 97412 88921',
          dateOfBirth: '2001-04-12',
        },
        message: 'Student authentication successful.',
        expiresIn: 3600 * 12,
      };
      this.saveMockSession(mockResult);
      return mockResult;
    }

    throw new Error('Invalid Student ID or password. Student credentials are provided by your academic institution.');
  }

  async register(payload: RegisterPayload): Promise<AuthResponse> {
    this.ensureBackendOrDevMock();
    if (!payload.termsAccepted) {
      throw new Error('You must accept the Terms of Service and Privacy Policy to create an account.');
    }
    if (payload.password !== payload.confirmPassword) {
      throw new Error('Password and confirm password do not match.');
    }
    if (!payload.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification.');
    }

    if (API_BASE_URL) {
      return this.request<AuthResponse>('/api/v1/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }

    await new Promise((resolve) => setTimeout(resolve, 900));
    const emailKey = payload.email.trim().toLowerCase();
    if (mockRegisteredUsers.has(emailKey)) {
      throw new Error('An account with this email address already exists. Please sign in instead.');
    }

    const newUser: UserProfile = {
      id: `usr_${Date.now()}`,
      name: payload.fullName.trim(),
      email: emailKey,
      username: payload.username.trim(),
      role: 'user',
      isEmailVerified: false,
    };
    mockRegisteredUsers.set(emailKey, { user: newUser, passwordHash: payload.password });

    return {
      success: true,
      message: 'Account registered successfully! You may now sign in with your credentials.',
      user: newUser,
    };
  }

  async forgotPassword(payload: ForgotPasswordPayload): Promise<{ success: boolean; message: string }> {
    this.ensureBackendOrDevMock();
    if (!payload.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification.');
    }

    if (API_BASE_URL) {
      return this.request<{ success: boolean; message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    if (import.meta.env.PROD || API_BASE_URL) {
      throw new Error(PROD_CONFIG_ERROR);
    }

    await new Promise((resolve) => setTimeout(resolve, 800));
    return {
      success: true,
      message: `Password reset instructions have been dispatched to the email on record for "${payload.emailOrUsername}". Please check your inbox within 10 minutes.`,
    };
  }

  async verifyEmail(token: string): Promise<AuthResponse> {
    if (!API_BASE_URL) {
      throw new Error('Backend API is not configured.');
    }
    return this.request<AuthResponse>('/api/v1/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ token }),
    });
  }

  async activateAccount(token: string, password: string, confirmPassword: string): Promise<AuthResponse> {
    if (!API_BASE_URL) {
      throw new Error('Backend API is not configured.');
    }
    return this.request<AuthResponse>('/api/v1/auth/activate-account', {
      method: 'POST',
      body: JSON.stringify({ token, password, confirmPassword }),
    });
  }

  async resetPassword(token: string, newPassword: string, confirmPassword: string): Promise<{ success: boolean; message: string }> {
    if (!API_BASE_URL) {
      throw new Error('Backend API is not configured.');
    }
    return this.request<{ success: boolean; message: string }>('/api/v1/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ token, newPassword, confirmPassword }),
    });
  }

  async handleGoogleCallback(authCode: string, state?: string | null): Promise<AuthResponse> {
    if (API_BASE_URL) {
      const result = await this.request<AuthResponse & { csrfToken?: string }>('/api/v1/auth/google/callback', {
        method: 'POST',
        body: JSON.stringify({ code: authCode, state: state || undefined }),
      });
      this.applyBackendSession(result);
      return result;
    }

    throw new Error('Google OAuth backend integration endpoint is pending server credentials.');
  }

  async refreshSession(): Promise<UserProfile | null> {
    if (IS_PRODUCTION && !API_BASE_URL) {
      return null;
    }
    if (!API_BASE_URL) {
      return this.getCurrentUser();
    }
    const signal = AbortSignal.timeout(15000);
    try {
      const result = await this.request<AuthResponse & { csrfToken?: string }>('/api/v1/auth/me', {
        method: 'GET', signal,
      });
      if (result.success && result.user) {
        this.applyBackendSession(result);
        return result.user;
      }
      return null;
    } catch (error) {
      if (signal.aborted || error instanceof TypeError) throw error;
      inMemoryUser = null;
      inMemoryCsrfToken = null;
      return null;
    }
  }

  private applyBackendSession(auth: AuthResponse & { csrfToken?: string }): void {
    inMemoryUser = auth.user || null;
    if (auth.csrfToken) {
      inMemoryCsrfToken = auth.csrfToken;
    }
  }

  private saveMockSession(auth: AuthResponse): void {
    if (auth.token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, auth.token);
    }
    if (auth.user) {
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(auth.user));
    }
  }

  getToken(): string | null {
    return API_BASE_URL || IS_PRODUCTION ? null : sessionStorage.getItem(SESSION_TOKEN_KEY);
  }

  acceptSavedProfile(profile: UserProfile): void {
    if (inMemoryUser?.id === profile.id) inMemoryUser = profile;
  }

  getCurrentUser(): UserProfile | null {
    if (API_BASE_URL || IS_PRODUCTION) {
      return inMemoryUser;
    }
    const raw = sessionStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    if (API_BASE_URL || IS_PRODUCTION) {
      return !!inMemoryUser;
    }
    return !!this.getToken() && !!this.getCurrentUser();
  }

  hasRole(role: UserRole): boolean {
    const user = this.getCurrentUser();
    return user?.role === role;
  }

  async logout(): Promise<void> {
    if (API_BASE_URL) {
      try {
        await this.request('/api/v1/auth/logout', { method: 'POST' });
      } catch {
        // Ignore network errors on logout and clear in-memory state
      }
      inMemoryUser = null;
      inMemoryCsrfToken = null;
      return;
    }
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    sessionStorage.removeItem(SESSION_USER_KEY);
  }
}

export const authService = new AuthService();
