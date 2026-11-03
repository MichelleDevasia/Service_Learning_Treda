import type { AdminUser } from '../types/admin';

const ADMIN_TOKEN_KEY = 'treda_admin_auth_token';
const ADMIN_USER_KEY = 'treda_admin_auth_user';
const FAILED_ATTEMPTS_KEY = 'treda_admin_failed_attempts';
const LOCKOUT_KEY = 'treda_admin_lockout_until';

export class AdminAuthService {
  private failedAttempts = 0;
  private lockoutUntil = 0;

  constructor() {
    this.failedAttempts = parseInt(sessionStorage.getItem(FAILED_ATTEMPTS_KEY) || '0', 10);
    this.lockoutUntil = parseInt(sessionStorage.getItem(LOCKOUT_KEY) || '0', 10);
  }

  isLockedOut(): { locked: boolean; remainingSeconds: number } {
    const now = Date.now();
    if (this.lockoutUntil > now) {
      const remaining = Math.ceil((this.lockoutUntil - now) / 1000);
      return { locked: true, remainingSeconds: remaining };
    }
    return { locked: false, remainingSeconds: 0 };
  }

  async login(username: string, password: string, captchaToken: string): Promise<AdminUser> {
    const lockCheck = this.isLockedOut();
    if (lockCheck.locked) {
      throw new Error(
        `Too many failed attempts. Administrative access temporarily locked. Please wait ${lockCheck.remainingSeconds} seconds.`
      );
    }

    if (!captchaToken) {
      throw new Error('Please complete the administrative CAPTCHA security challenge.');
    }

    // Simulate backend verification delay
    await new Promise((resolve) => setTimeout(resolve, 600));

    const cleanUser = username.trim().toLowerCase();
    const isMasterUser =
      (cleanUser === 'admin' || cleanUser === 'admin@tredabangalore.org' || cleanUser === 'director') &&
      password === 'Admin@Treda2026';
    const isEvaluationUser = cleanUser === 'user123' && password === 'usertest123';

    if (isMasterUser || isEvaluationUser) {
      // Successful authentication: reset failed attempts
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

    // Failed attempt tracking
    this.failedAttempts += 1;
    sessionStorage.setItem(FAILED_ATTEMPTS_KEY, this.failedAttempts.toString());

    if (this.failedAttempts >= 5) {
      this.lockoutUntil = Date.now() + 60 * 1000; // 60-second lock
      sessionStorage.setItem(LOCKOUT_KEY, this.lockoutUntil.toString());
      throw new Error('Security Alert: 5 invalid login attempts detected. Console locked for 60 seconds.');
    }

    throw new Error(
      `Invalid Administrator credentials. (${5 - this.failedAttempts} attempts remaining before temporary lockout)`
    );
  }

  getCurrentAdmin(): AdminUser | null {
    const raw = sessionStorage.getItem(ADMIN_USER_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as AdminUser;
    } catch {
      return null;
    }
  }

  isAuthenticated(): boolean {
    return !!sessionStorage.getItem(ADMIN_TOKEN_KEY) && !!this.getCurrentAdmin();
  }

  logout(): void {
    sessionStorage.removeItem(ADMIN_TOKEN_KEY);
    sessionStorage.removeItem(ADMIN_USER_KEY);
  }
}

export const adminAuthService = new AdminAuthService();

