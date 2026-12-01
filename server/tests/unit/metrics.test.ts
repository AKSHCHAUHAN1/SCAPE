import { describe, it, expect, vi, beforeEach } from 'vitest';

const { mockGetJobCounts } = vi.hoisted(() => ({
  mockGetJobCounts: vi.fn(),
}));

vi.mock('../../src/queue/index.js', () => ({
  provisioningQueue: {
    getJobCounts: mockGetJobCounts,
  },
}));

import { recordHttpRequest, renderPrometheusMetrics } from '../../src/utils/metrics.js';

describe('Prometheus Metrics Utility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders HTTP, uptime, and BullMQ queue metrics without exposing private service or cost totals', async () => {
    recordHttpRequest('GET', 200, 12);
    mockGetJobCounts.mockResolvedValueOnce({ waiting: 1, active: 0, completed: 5, failed: 0, delayed: 0 });

    const output = await renderPrometheusMetrics();

    expect(output).toContain('scape_uptime_seconds');
    expect(output).toContain('scape_http_requests_total{method="GET",status="200"}');
    expect(output).toContain('scape_http_request_duration_seconds_count');
    expect(output).toContain('scape_queue_jobs{state="waiting"} 1');
    expect(output).not.toContain('services_total');
    expect(output).not.toContain('cost_total');
  });
});
