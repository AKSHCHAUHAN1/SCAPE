import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { servicesApi } from '../api/services.js';
import type { CreateServiceInput } from '../types/index.js';

export function useServices(refetchInterval?: number) {
  return useQuery({
    queryKey: ['services'],
    queryFn: () => servicesApi.getServices(),
    staleTime: 10000,
    refetchInterval: (query) => {
      if (refetchInterval !== undefined) return refetchInterval;
      const hasInFlight = query.state.data?.some((service) =>
        ['pending', 'provisioning', 'decommissioning'].includes(service.status),
      );
      return hasInFlight ? 5000 : false;
    },
  });
}

export function useValidateGitHubRepository() {
  return useMutation({
    mutationFn: (repositoryUrl: string) => servicesApi.validateGitHubRepository(repositoryUrl),
  });
}

export function useCreateService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateServiceInput) => servicesApi.createService(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['platformMetrics'] });
    },
  });
}

export function useDeleteService() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => servicesApi.deleteService(id),
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      queryClient.invalidateQueries({ queryKey: ['service', id] });
      queryClient.invalidateQueries({ queryKey: ['serviceJobs', id] });
      queryClient.invalidateQueries({ queryKey: ['serviceAuditLogs', id] });
      queryClient.invalidateQueries({ queryKey: ['accountAuditLogs'] });
      queryClient.invalidateQueries({ queryKey: ['costSummary'] });
      queryClient.invalidateQueries({ queryKey: ['platformMetrics'] });
    },
  });
}
