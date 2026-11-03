export type UserRole = 'admin' | 'user' | 'student';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  username: string;
  role: UserRole;
  studentId?: string;
  department?: string;
  avatarUrl?: string;
  isEmailVerified?: boolean;
  programme?: string;
  academicYear?: string;
  currentSemester?: string;
  phone?: string;
  dateOfBirth?: string;
  address?: string;
  qualification?: string;
}

export interface AdminLoginCredentials {
  username: string;
  password: string;
  captchaToken: string;
  rememberMe?: boolean;
}

export interface UserLoginCredentials {
  usernameOrEmail: string;
  password: string;
  captchaToken: string;
  rememberMe?: boolean;
}

export interface StudentLoginCredentials {
  studentIdOrUsername: string;
  password: string;
  captchaToken: string;
  rememberMe?: boolean;
}

export interface RegisterPayload {
  fullName: string;
  email: string;
  mobile: string;
  username: string;
  password: string;
  confirmPassword: string;
  captchaToken: string;
  termsAccepted: boolean;
}

export interface ForgotPasswordPayload {
  emailOrUsername: string;
  captchaToken: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: UserProfile;
  message?: string;
  expiresIn?: number;
}
