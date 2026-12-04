import { provisioningQueue } from '../queue/index.js';

const SERVER_START_TIME = Date.now();
const httpRequestCounts = new Map<string, number>();
let httpDurationSumSeconds = 0;
let httpRequestTotalCount = 0;

function escapeLabelValue(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

export function recordHttpRequest(method: string, statusCode: number, durationMs: number): void {
  const key = `${method.toUpperCase()}:${statusCode}`;
  httpRequestCounts.set(key, (httpRequestCounts.get(key) ?? 0) + 1);
  httpRequestTotalCount += 1;
  httpDurationSumSeconds += Math.max(0, durationMs) / 1000;
}

export async function renderPrometheusMetrics(): Promise<string> {
  const uptimeSeconds = (Date.now() - SERVER_START_TIME) / 1000;
  const lines: string[] = [
    '# HELP scape_uptime_seconds Total time the server has been running in seconds',
    '# TYPE scape_uptime_seconds gauge',
    `scape_uptime_seconds ${uptimeSeconds.toFixed(2)}`,
    '',
    '# HELP scape_http_requests_total Total HTTP requests handled by the API server',
    '# TYPE scape_http_requests_total counter',
  ];

  for (const [key, count] of [...httpRequestCounts.entries()].sort()) {
    const [method, status] = key.split(':');
    lines.push(`scape_http_requests_total{method="${escapeLabelValue(method)}",status="${escapeLabelValue(status)}"} ${count}`);
  }

  lines.push(
    '',
    '# HELP scape_http_request_duration_seconds_sum Total cumulative HTTP request duration in seconds',
    '# TYPE scape_http_request_duration_seconds_sum counter',
    `scape_http_request_duration_seconds_sum ${httpDurationSumSeconds.toFixed(4)}`,
    '# HELP scape_http_request_duration_seconds_count Total HTTP requests timed',
    '# TYPE scape_http_request_duration_seconds_count counter',
    `scape_http_request_duration_seconds_count ${httpRequestTotalCount}`,
  );

  let timer: NodeJS.Timeout | undefined;
  try {
    const queueCounts = await Promise.race([
      provisioningQueue.getJobCounts('waiting', 'active', 'completed', 'failed', 'delayed'),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Redis queue metrics timeout')), 500);
        timer.unref?.();
      }),
    ]);
    lines.push('', '# HELP scape_queue_jobs BullMQ provisioning queue job counts by state', '# TYPE scape_queue_jobs gauge');
    for (const [state, count] of Object.entries(queueCounts)) {
      lines.push(`scape_queue_jobs{state="${escapeLabelValue(state)}"} ${count}`);
    }
  } catch {
    // Keep /metrics available even when Redis connectivity is degraded.
  } finally {
    if (timer) clearTimeout(timer);
  }

  lines.push('');
  return lines.join('\n');
}
