import apiClient from './index.js';
import type {
  NotificationPreferences,
  SessionAndDeviceHistoryResponse,
  User,
} from '../types/index.js';

export interface RegisterPayload {
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthResponseData {
  accessToken: string;
  user: User;
}

export interface UpdateProfilePayload {
  name?: string | null;
  email?: string;
  notifications?: Partial<NotificationPreferences>;
  awsSettings?: {
    defaultRegion?: string | null;
    defaultEnvironment?: 'development' | 'staging' | 'production';
    defaultEc2InstanceType?: string | null;
  };
}

export interface ChangePasswordPayload {
  currentPassword: string;
  newPassword: string;
}

export interface DeleteAccountPayload {
  currentPassword: string;
}

export const authApi = {
  /**
   * Register a new user account.
   */
  async register(payload: RegisterPayload): Promise<AuthResponseData> {
    const { data } = await apiClient.post<AuthResponseData>('/auth/register', payload);
    return data;
  },

  /**
   * Log in with existing credentials.
   */
  async login(payload: LoginPayload): Promise<AuthResponseData> {
    const { data } = await apiClient.post<AuthResponseData>('/auth/login', payload);
    return data;
  },

  /**
   * Terminate user session and clear refresh cookie.
   */
  async logout(): Promise<void> {
    await apiClient.post('/auth/logout');
  },

  /**
   * Fetch currently authenticated user profile and settings.
   */
  async getMe(): Promise<User> {
    const { data } = await apiClient.get<User>('/users/me');
    return data;
  },

  /**
   * Update currently authenticated user profile, notification preferences, or AWS defaults.
   */
  async updateMe(payload: UpdateProfilePayload): Promise<User> {
    const { data } = await apiClient.patch<User>('/users/me', payload);
    return data;
  },

  /**
   * Change the authenticated user's password.
   */
  async changePassword(payload: ChangePasswordPayload): Promise<{ message: string }> {
    const { data } = await apiClient.patch<{ message: string }>('/users/me/password', payload);
    return data;
  },

  /**
   * Delete the authenticated user's account (allowed only when all services are decommissioned).
   */
  async deleteAccount(payload: DeleteAccountPayload): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>('/users/me', { data: payload });
    return data;
  },

  /**
   * Fetch session history and device history for the authenticated user.
   */
  async getSessions(): Promise<SessionAndDeviceHistoryResponse> {
    const { data } = await apiClient.get<SessionAndDeviceHistoryResponse>('/users/me/sessions');
    return data;
  },

  /**
   * Revoke a specific session by ID.
   */
  async revokeSession(sessionId: string): Promise<{ message: string }> {
    const { data } = await apiClient.delete<{ message: string }>(`/users/me/sessions/${sessionId}`);
    return data;
  },

  /**
   * Revoke all other active sessions.
   */
  async revokeOtherSessions(): Promise<{ revokedCount: number }> {
    const { data } = await apiClient.delete<{ revokedCount: number }>('/users/me/sessions');
    return data;
  },
};
