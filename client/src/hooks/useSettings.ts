import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  authApi,
  type ChangePasswordPayload,
  type DeleteAccountPayload,
  type UpdateProfilePayload,
} from '../api/auth.js';
import { useAuthStore } from '../store/authStore.js';

export function useUserProfile() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return useQuery({
    queryKey: ['userProfile'],
    queryFn: async () => {
      const profile = await authApi.getMe();
      useAuthStore.getState().setUser(profile);
      return profile;
    },
    enabled: isAuthenticated,
    staleTime: 30000,
  });
}

export function useUserSessions() {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);

  return useQuery({
    queryKey: ['userSessions'],
    queryFn: () => authApi.getSessions(),
    enabled: isAuthenticated,
    staleTime: 15000,
  });
}

export function useUpdateUserProfile() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: UpdateProfilePayload) => authApi.updateMe(payload),
    onSuccess: (updatedUser) => {
      useAuthStore.getState().setUser(updatedUser);
      queryClient.setQueryData(['userProfile'], updatedUser);
      queryClient.invalidateQueries({ queryKey: ['accountAuditLogs'] });
    },
  });
}

export function useChangePassword() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: ChangePasswordPayload) => authApi.changePassword(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userSessions'] });
      queryClient.invalidateQueries({ queryKey: ['accountAuditLogs'] });
    },
  });
}

export function useDeleteAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: DeleteAccountPayload) => authApi.deleteAccount(payload),
    onSuccess: () => {
      queryClient.clear();
      useAuthStore.getState().logout();
    },
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (sessionId: string) => authApi.revokeSession(sessionId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userSessions'] });
      queryClient.invalidateQueries({ queryKey: ['accountAuditLogs'] });
    },
  });
}

export function useRevokeOtherSessions() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => authApi.revokeOtherSessions(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['userSessions'] });
      queryClient.invalidateQueries({ queryKey: ['accountAuditLogs'] });
    },
  });
}
