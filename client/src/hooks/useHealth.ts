import { useQuery } from '@tanstack/react-query';
import { healthApi } from '../api/health.js';

/**
 * Polls /health/metrics every 10 seconds — powers the live dashboard readout.
 */
export function usePlatformMetrics() {
  return useQuery({
    queryKey: ['platformMetrics'],
    queryFn: () => healthApi.getMetrics(),
    refetchInterval: 10_000,
    staleTime: 5_000,
  });
}

/**
 * Single-shot readiness check.
 */
export function useHealthReady() {
  return useQuery({
    queryKey: ['healthReady'],
    queryFn: () => healthApi.getReady(),
    refetchInterval: 30000,
    staleTime: 20000,
  });
}
