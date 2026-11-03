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
 * BACKEND API SPECIFICATION CONTRACT:
 * - POST /api/auth/login/admin      -> { username, password, captchaToken }
 * - POST /api/auth/login/user       -> { usernameOrEmail, password, captchaToken }
 * - POST /api/auth/login/student    -> { studentIdOrUsername, password, captchaToken }
 * - POST /api/auth/register         -> RegisterPayload
 * - POST /api/auth/forgot-password  -> { emailOrUsername, captchaToken }
 * - POST /api/auth/oauth/google     -> { authCode }
 * - POST /api/auth/verify-captcha   -> { captchaToken }
 * - GET  /api/auth/me               -> Headers: { Authorization: 'Bearer <token>' }
 * - POST /api/auth/logout           -> Headers: { Authorization: 'Bearer <token>' }
 */

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';
const SESSION_TOKEN_KEY = 'treda_auth_token';
const SESSION_USER_KEY = 'treda_auth_user';

// In-memory registered user storage for development session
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
  /**
   * Helper to perform real backend request if API_BASE_URL is active
   */
  private async request<T>(endpoint: string, options: RequestInit): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.message || `Request failed with status ${response.status}`);
    }

    return response.json();
  }

  /**
   * ADMIN LOGIN FLOW
   * Backed by role-based backend authorization.
   * No self-registration or Google OAuth allowed for admins.
   */
  async loginAdmin(credentials: AdminLoginCredentials): Promise<AuthResponse> {
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      try {
        const result = await this.request<AuthResponse>('/api/auth/login/admin', {
          method: 'POST',
          body: JSON.stringify(credentials),
        });
        if (result.user?.role !== 'admin') {
          throw new Error('Access denied: The authenticated account is not provisioned as an Administrator.');
        }
        this.saveSession(result);
        return result;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : 'Admin authentication failed.');
      }
    }

    // Development fallback mock with verification simulation
    await new Promise((resolve) => setTimeout(resolve, 800));

    const sanitizedUser = credentials.username.trim().toLowerCase();
    // Default authorized admin credentials for testing
    if (((sanitizedUser === 'admin' || sanitizedUser === 'treda_admin' || sanitizedUser === 'admin@treda.org') &&
        credentials.password === 'Admin@Treda2026') ||
        (sanitizedUser === 'user123' && credentials.password === 'usertest123')) {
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
      this.saveSession(mockResult);
      return mockResult;
    }

    // Invalid credentials or role mismatch
    if (sanitizedUser.includes('student')) {
      throw new Error('Unauthorized role: This account is not an Administrator.');
    }
    throw new Error('Invalid Administrator username or password. Please verify your credentials or contact TREDA IT Support.');
  }

  /**
   * GENERAL USER LOGIN FLOW
   * Open to prospective students, counsellors, general public, and social workers.
   */
  async loginUser(credentials: UserLoginCredentials): Promise<AuthResponse> {
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      try {
        const result = await this.request<AuthResponse>('/api/auth/login/user', {
          method: 'POST',
          body: JSON.stringify(credentials),
        });
        this.saveSession(result);
        return result;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : 'User authentication failed.');
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 800));

    const identifier = credentials.usernameOrEmail.trim().toLowerCase();

    // Check newly registered users in development session
    for (const [emailKey, stored] of mockRegisteredUsers.entries()) {
      if ((identifier === emailKey.toLowerCase() || identifier === stored.user.username.toLowerCase()) &&
          credentials.password === stored.passwordHash) {
        const mockResult: AuthResponse = {
          success: true,
          token: `treda_jwt_user_${Date.now()}_secure`,
          user: stored.user,
          message: 'User authentication successful.',
          expiresIn: 3600 * 24,
        };
        this.saveSession(mockResult);
        return mockResult;
      }
    }

    // Pre-configured evaluation credential
    if (((identifier === 'user' || identifier === 'learner@treda.org' || identifier === 'anita_s') &&
        credentials.password === 'Learner@2026') ||
        (identifier === 'user123' && credentials.password === 'usertest123')) {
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
      this.saveSession(mockResult);
      return mockResult;
    }

    throw new Error('Invalid email/username or password. If you are new, please click "Create an account".');
  }

  /**
   * STUDENT LOGIN FLOW
   * Open to students enrolled via affiliated universities (e.g. MLCU) or colleges.
   * Credentials issued by respective institutions.
   */
  async loginStudent(credentials: StudentLoginCredentials): Promise<AuthResponse> {
    if (!credentials.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification to proceed.');
    }

    if (API_BASE_URL) {
      try {
        const result = await this.request<AuthResponse>('/api/auth/login/student', {
          method: 'POST',
          body: JSON.stringify(credentials),
        });
        if (result.user?.role !== 'student') {
          throw new Error('Access denied: The authenticated account is not registered as an active student.');
        }
        this.saveSession(result);
        return result;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : 'Student authentication failed.');
      }
    }

    await new Promise((resolve) => setTimeout(resolve, 800));

    const idInput = credentials.studentIdOrUsername.trim().toUpperCase();

    // Default student evaluation credential
    if (((idInput === 'STUDENT' || idInput === 'TREDA-STU-2026-08' || idInput === 'STU2026') &&
        credentials.password === 'Student@2026') ||
        (idInput === 'USER123' && credentials.password === 'usertest123')) {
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
      this.saveSession(mockResult);
      return mockResult;
    }

    throw new Error('Invalid Student ID or password. Student credentials are provided by your academic institution.');
  }

  /**
   * GENERAL USER REGISTRATION
   * Assigns default 'user' role only. Does not grant student or admin status.
   */
  async register(payload: RegisterPayload): Promise<AuthResponse> {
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
      try {
        const result = await this.request<AuthResponse>('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        return result;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : 'Registration failed.');
      }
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

    mockRegisteredUsers.set(emailKey, {
      user: newUser,
      passwordHash: payload.password,
    });

    return {
      success: true,
      message: 'Account registered successfully! You may now sign in with your credentials.',
      user: newUser,
    };
  }

  /**
   * FORGOT PASSWORD REQUEST
   */
  async forgotPassword(payload: ForgotPasswordPayload): Promise<{ success: boolean; message: string }> {
    if (!payload.captchaToken) {
      throw new Error('Please complete the CAPTCHA verification.');
    }

    if (API_BASE_URL) {
      return this.request<{ success: boolean; message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }

    await new Promise((resolve) => setTimeout(resolve, 800));

    return {
      success: true,
      message: `Password reset instructions have been dispatched to the email on record for "${payload.emailOrUsername}". Please check your inbox within 10 minutes.`,
    };
  }

  /**
   * GOOGLE OAUTH EXCHANGE
   */
  async handleGoogleCallback(authCode: string): Promise<AuthResponse> {
    if (API_BASE_URL) {
      const result = await this.request<AuthResponse>('/api/auth/oauth/google', {
        method: 'POST',
        body: JSON.stringify({ code: authCode }),
      });
      this.saveSession(result);
      return result;
    }

    throw new Error('Google OAuth backend integration endpoint is pending server credentials.');
  }

  /**
   * SESSION MANAGEMENT
   * Stored in sessionStorage for strict session isolation.
   */
  private saveSession(auth: AuthResponse): void {
    if (auth.token) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, auth.token);
    }
    if (auth.user) {
      sessionStorage.setItem(SESSION_USER_KEY, JSON.stringify(auth.user));
    }
  }

  getToken(): string | null {
    return sessionStorage.getItem(SESSION_TOKEN_KEY);
  }

  getCurrentUser(): UserProfile | null {
    const raw = sessionStorage.getItem(SESSION_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as UserProfile;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    return !!this.getToken() && !!this.getCurrentUser();
  }

  hasRole(role: UserRole): boolean {
    const user = this.getCurrentUser();
    return user?.role === role;
  }

  logout(): void {
    sessionStorage.removeItem(SESSION_TOKEN_KEY);
    sessionStorage.removeItem(SESSION_USER_KEY);
  }
}

export const authService = new AuthService();
