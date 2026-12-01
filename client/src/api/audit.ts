import apiClient from './index.js';
import type { AuditLogEntry } from '../types/index.js';

export const auditApi = {
  async getAccountAuditLogs(params?: {
    action?: string;
    resourceType?: string;
    limit?: number;
    offset?: number;
  }): Promise<AuditLogEntry[]> {
    const { data } = await apiClient.get<AuditLogEntry[]>('/audit-logs', { params });
    return data;
  },

  async getServiceAuditLogs(serviceId: string, limit = 50): Promise<AuditLogEntry[]> {
    const { data } = await apiClient.get<AuditLogEntry[]>(`/services/${serviceId}/audit-logs`, {
      params: { limit },
    });
    return data;
  },
};
