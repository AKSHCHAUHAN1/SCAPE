import { query } from '../../database/index.js';
import { AppError } from '../../middleware/errorHandler.js';
import { getServiceById } from '../services/services.service.js';
import { AwsCostExplorerClient } from './explorer-client.js';
import { logger } from '../../utils/logger.js';
import type { RecordCostInput } from './cost.schema.js';
import type { ServiceCostEstimateRequest } from './cost.schema.js';
import {
  estimateServiceCost as estimateInfrastructureCost,
  resolveLifecycleCostProfile,
  type LifecycleCostProfile,
} from './cost-estimator.js';

interface CostRecordRow {
  id: string;
  service_id: string;
  period_start: string;
  period_end: string;
  amount_usd: string;
  currency: string;
  aws_resource_ids: any;
  aws_service_costs: any;
  synced_at: Date;
  created_at: Date;
}

export async function estimateConfiguredServiceCost(input: ServiceCostEstimateRequest) {
  const template = await query<{ terraform_module_path: string }>(
    'SELECT terraform_module_path FROM service_templates WHERE id = $1 AND is_active = true',
    [input.templateId],
  );
  if (!template.rowCount) {
    throw new AppError(404, 'TEMPLATE_NOT_FOUND', 'Service template not found or inactive.');
  }
  try {
    return await estimateInfrastructureCost({
      region: input.region,
      modulePath: template.rows[0].terraform_module_path,
      environment: input.environment,
      computeMode: input.computeMode,
      ec2InstanceType: input.ec2InstanceType,
      requestedVcpu: input.requestedVcpu,
      requestedMemoryGiB: input.requestedMemoryGiB,
      includeDatabase: input.includeDatabase,
      expectedDurationHours: input.expectedDurationHours,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not retrieve current AWS Pricing data.';
    throw new AppError(503, 'COST_ESTIMATE_UNAVAILABLE', message);
  }
}

function formatCostRecord(row: CostRecordRow) {
  // period_start / period_end are returned as strings from PostgreSQL date columns
  const pStart = String(row.period_start).substring(0, 10);
  const pEnd = String(row.period_end).substring(0, 10);

  return {
    id: row.id,
    serviceId: row.service_id,
    periodStart: pStart,
    periodEnd: pEnd,
    amountUsd: parseFloat(row.amount_usd),
    currency: row.currency,
    awsServices: Array.isArray(row.aws_resource_ids)
      ? row.aws_resource_ids.filter((service: unknown): service is string =>
          typeof service === 'string' && service !== 'AWS service')
      : [],
    awsServiceCosts: Array.isArray(row.aws_service_costs) ? row.aws_service_costs : [],
    syncedAt: row.synced_at,
    createdAt: row.created_at,
  };
}

interface ServiceCostInput {
  id: string;
  name?: string;
  status?: string;
  region?: string;
  environment?: string;
  computeMode?: 'fargate' | 'ec2';
  ec2InstanceType?: string | null;
  requestedVcpu?: number;
  requestedMemoryGiB?: number;
  includeDatabase?: boolean;
  expectedDurationHours?: number;
  estimatedHourlyCostUsd?: number | null;
  estimatedTotalCostUsd?: number | null;
  infrastructureStartedAt?: Date | string | null;
  infrastructureDecommissionedAt?: Date | string | null;
  terraformModulePath?: string | null;
  templateType?: string | null;
  templateName?: string | null;
}

function inferModulePath(service: ServiceCostInput): string | null {
  if (service.terraformModulePath) return service.terraformModulePath;
  if (service.templateType) return `terraform/modules/${service.templateType}`;
  const lowerName = service.templateName?.toLowerCase() ?? '';
  if (lowerName.includes('static')) return 'terraform/modules/static-frontend';
  if (lowerName.includes('python')) return 'terraform/modules/python-api';
  if (lowerName.includes('container')) return 'terraform/modules/container-api';
  if (lowerName.includes('node')) return 'terraform/modules/nodejs-api';
  if (service.region || service.computeMode || service.ec2InstanceType) {
    return 'terraform/modules/nodejs-api';
  }
  return null;
}

function roundCurrency(value: number, decimals = 2): number {
  return Number(value.toFixed(decimals));
}

function splitMonthlyRuntimeHours(startMs: number, endMs: number): Array<{ month: string; hours: number }> {
  if (endMs <= startMs) return [];
  const buckets: Array<{ month: string; hours: number }> = [];
  let cursor = startMs;
  while (cursor < endMs) {
    const d = new Date(cursor);
    const nextMonthStart = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
    const segmentEnd = Math.min(endMs, nextMonthStart);
    const month = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    buckets.push({ month, hours: (segmentEnd - cursor) / 3_600_000 });
    cursor = segmentEnd;
  }
  return buckets;
}

async function resolveServiceLifecycleMetrics(
  service: ServiceCostInput,
  awsActualTotal: number | null,
) {
  const expectedDurationHours = Number(service.expectedDurationHours ?? 24);
  const modulePath = inferModulePath(service);

  let profile: LifecycleCostProfile | null = null;
  if (modulePath) {
    profile = await Promise.resolve(
      resolveLifecycleCostProfile({
        region: service.region || 'ap-south-1',
        modulePath,
        environment: service.environment === 'staging' || service.environment === 'production'
          ? service.environment
          : 'development',
        computeMode: service.computeMode === 'fargate' ? 'fargate' : 'ec2',
        ec2InstanceType: service.ec2InstanceType ?? 't3.small',
        requestedVcpu: Number(service.requestedVcpu ?? 0.5),
        requestedMemoryGiB: Number(service.requestedMemoryGiB ?? 1),
        includeDatabase: service.includeDatabase,
        expectedDurationHours,
      }),
    ).catch(() => null);
  }

  const estimatedHourlyCostUsd = service.estimatedHourlyCostUsd ?? profile?.hourlyEstimateUsd ?? null;
  const estimatedTotalCostUsd = service.estimatedTotalCostUsd
    ?? (estimatedHourlyCostUsd !== null ? roundCurrency(estimatedHourlyCostUsd * expectedDurationHours, 2) : null);

  // Backfill newly computed estimates into Postgres so old and new services share stored baselines.
  if (
    service.id
    && (service.estimatedHourlyCostUsd == null || service.estimatedTotalCostUsd == null)
    && estimatedHourlyCostUsd !== null
    && estimatedTotalCostUsd !== null
  ) {
    await Promise.resolve(
      query(
        `UPDATE services
         SET estimated_hourly_cost_usd = COALESCE(estimated_hourly_cost_usd, $2),
             estimated_total_cost_usd = COALESCE(estimated_total_cost_usd, $3)
         WHERE id = $1`,
        [service.id, estimatedHourlyCostUsd, estimatedTotalCostUsd],
      ),
    ).catch(() => undefined);
  }

  const startedAt = service.infrastructureStartedAt
    ? new Date(service.infrastructureStartedAt).getTime()
    : null;
  const completedAt = service.infrastructureDecommissionedAt
    ? new Date(service.infrastructureDecommissionedAt).getTime()
    : Date.now();
  const rawRuntimeHours = startedAt === null ? null : Math.max(0, (completedAt - startedAt) / 3_600_000);
  const actualRuntimeHours = rawRuntimeHours === null ? null : Number(rawRuntimeHours.toFixed(2));

  const runtimeEstimatedUsd = rawRuntimeHours !== null && estimatedHourlyCostUsd !== null
    ? roundCurrency(estimatedHourlyCostUsd * rawRuntimeHours, 2)
    : null;

  const isDecommissioned = service.status === 'decommissioned';
  const ongoingCostUsd = !isDecommissioned && rawRuntimeHours !== null
    ? (awsActualTotal !== null ? roundCurrency(awsActualTotal, 2) : runtimeEstimatedUsd)
    : null;
  const finalCostUsd = isDecommissioned
    ? (awsActualTotal !== null ? roundCurrency(awsActualTotal, 2) : (runtimeEstimatedUsd ?? 0))
    : null;
  const effectiveCostUsd = awsActualTotal !== null
    ? roundCurrency(awsActualTotal, 2)
    : isDecommissioned
      ? finalCostUsd
      : ongoingCostUsd;

  const costSource = awsActualTotal !== null
    ? 'aws_actual' as const
    : profile?.source ?? (estimatedHourlyCostUsd !== null ? 'reference_baseline' as const : 'none' as const);

  const componentHours = rawRuntimeHours !== null && rawRuntimeHours > 0
    ? rawRuntimeHours
    : expectedDurationHours;
  const estimatedServiceBreakdown = profile
    ? profile.components.map((component) => ({
        serviceName: component.serviceName,
        amountUsd: roundCurrency(component.hourlyUsd * componentHours, 2),
      }))
    : [];

  const monthlyEstimatedBuckets = startedAt !== null && estimatedHourlyCostUsd !== null
    ? splitMonthlyRuntimeHours(startedAt, completedAt).map((bucket) => ({
        month: bucket.month,
        amountUsd: roundCurrency(bucket.hours * estimatedHourlyCostUsd!, 4),
      }))
    : [];

  return {
    expectedDurationHours,
    actualRuntimeHours,
    estimatedHourlyCostUsd: estimatedHourlyCostUsd !== null ? Number(estimatedHourlyCostUsd.toFixed(6)) : null,
    estimatedTotalCostUsd,
    ongoingCostUsd,
    finalCostUsd,
    effectiveCostUsd,
    costSource,
    estimatedServiceBreakdown,
    monthlyEstimatedBuckets,
  };
}

/**
 * Get cost history for a specific service.
 */
export async function getCostsByServiceId(
  serviceId: string,
  period: string | undefined,
  ownerId: string,
) {
  const service = await getServiceById(serviceId, ownerId);

  let q = `SELECT * FROM cost_records WHERE service_id = $1`;
  const params: any[] = [serviceId];

  if (period) {
    q += ` AND TO_CHAR(period_start, 'YYYY-MM') = $2`;
    params.push(period);
  }

  q += ` ORDER BY period_start ASC`;

  const result = await query<CostRecordRow>(q, params);
  const records = result.rows.map(formatCostRecord);

  // Calculate aggregations
  const totalAmount = records.reduce((acc, curr) => acc + curr.amountUsd, 0);
  const awsTotal = records.length ? parseFloat(totalAmount.toFixed(2)) : null;

  // Use only exact AWS service-group amounts returned by Cost Explorer.
  const awsServiceBreakdown: Record<string, number> = {};
  for (const r of records) {
    for (const serviceCost of r.awsServiceCosts) {
      awsServiceBreakdown[serviceCost.serviceName] =
        (awsServiceBreakdown[serviceCost.serviceName] || 0) + Number(serviceCost.amountUsd);
    }
  }

  const lifecycle = await resolveServiceLifecycleMetrics(service, awsTotal);

  return {
    serviceId,
    serviceName: service.name,
    serviceStatus: service.status,
    hasAwsData: records.length > 0,
    totalUsd: awsTotal,
    estimatedHourlyCostUsd: lifecycle.estimatedHourlyCostUsd,
    estimatedTotalCostUsd: lifecycle.estimatedTotalCostUsd,
    ongoingCostUsd: lifecycle.ongoingCostUsd,
    finalCostUsd: lifecycle.finalCostUsd,
    effectiveCostUsd: lifecycle.effectiveCostUsd,
    costSource: lifecycle.costSource,
    expectedDurationHours: lifecycle.expectedDurationHours,
    actualRuntimeHours: lifecycle.actualRuntimeHours,
    records,
    awsServiceBreakdown: Object.entries(awsServiceBreakdown).map(([serviceName, amount]) => ({
      serviceName,
      amountUsd: parseFloat(amount.toFixed(2)),
    })),
    estimatedServiceBreakdown: lifecycle.estimatedServiceBreakdown,
    monthlyEstimatedTrend: lifecycle.monthlyEstimatedBuckets.map((b) => ({
      month: b.month,
      amountUsd: roundCurrency(b.amountUsd, 2),
    })),
  };
}

/**
 * Get aggregate cost summary across services owned by one account.
 */
function emptyCostSummary(servicesCount = 0) {
  return {
    hasAwsData: false,
    totalCostUsd: null,
    monthlyCostUsd: null,
    estimatedTotalPlannedUsd: null,
    ongoingCostUsd: null,
    decommissionedTotalCostUsd: null,
    totalTrackedCostUsd: null,
    monthlyTrackedCostUsd: null,
    hourlyBurnRateUsd: 0,
    projectedMonthlyBurnUsd: 0,
    activeServicesCount: 0,
    decommissionedServicesCount: 0,
    servicesCount,
    servicesCosts: [],
    monthlyTrend: [],
    estimatedMonthlyTrend: [],
    estimatedServiceMix: [],
  };
}

export async function getCostSummary(ownerId: string) {
  const services = await query(
    'SELECT id, name, status FROM services WHERE owner_id = $1',
    [ownerId],
  );
  const serviceIds = services.rows.map((s: any) => s.id);

  if (serviceIds.length === 0) {
    return emptyCostSummary();
  }

  const costRes = await query<CostRecordRow>(
    `SELECT * FROM cost_records 
     WHERE service_id = ANY($1::uuid[]) 
     ORDER BY period_start ASC`,
    [serviceIds],
  );
  const detailedRes = await Promise.resolve(
    query<any>(
      `SELECT s.*, st.name AS template_name, st.template_type AS template_type, st.terraform_module_path AS terraform_module_path
       FROM services s
       LEFT JOIN service_templates st ON st.id = s.template_id
       WHERE s.owner_id = $1
       ORDER BY s.created_at DESC`,
      [ownerId],
    ),
  ).catch(() => undefined);

  const detailedRows = detailedRes && Array.isArray(detailedRes.rows) && detailedRes.rows.length > 0
    ? detailedRes.rows
    : services.rows;

  const records = (costRes?.rows ?? []).map(formatCostRecord);
  const hasAwsData = records.length > 0;
  const totalCostUsd = hasAwsData
    ? parseFloat(records.reduce((acc, r) => acc + r.amountUsd, 0).toFixed(2))
    : null;

  // Current month cost
  const currentMonthStr = new Date().toISOString().substring(0, 7);
  const currentMonthRecords = records.filter((r) => r.periodStart.startsWith(currentMonthStr));
  const currentMonthCost = currentMonthRecords.length
    ? parseFloat(currentMonthRecords.reduce((acc, r) => acc + r.amountUsd, 0).toFixed(2))
    : null;

  // Monthly trend
  const trendMap: Record<string, number> = {};
  for (const r of records) {
    const month = r.periodStart.substring(0, 7);
    trendMap[month] = (trendMap[month] || 0) + r.amountUsd;
  }

  const monthlyTrend = Object.entries(trendMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({
      month,
      amountUsd: parseFloat(amount.toFixed(2)),
    }));

  // Cost per service
  const serviceCostMap: Record<string, number> = {};
  for (const r of records) {
    serviceCostMap[r.serviceId] = (serviceCostMap[r.serviceId] || 0) + r.amountUsd;
  }

  const estimatedTrendMap: Record<string, number> = {};
  const estimatedMixMap: Record<string, number> = {};

  let plannedSum = 0;
  let hasPlannedEstimate = false;
  let ongoingSum = 0;
  let hasOngoingCost = false;
  let decommissionedSum = 0;
  let hasDecommissionedCost = false;
  let trackedSum = 0;
  let hasTrackedCost = false;
  let currentMonthAccruedSum = 0;
  let hasCurrentMonthAccrued = false;
  let hourlyBurnRateUsd = 0;
  let activeServicesCount = 0;
  let decommissionedServicesCount = 0;

  const servicesCosts = await Promise.all(detailedRows.map(async (s: any) => {
    const hasRecordsForService = records.some((r) => r.serviceId === s.id);
    const awsTotalUsd = hasRecordsForService
      ? parseFloat((serviceCostMap[s.id] || 0).toFixed(2))
      : null;

    const lifecycle = await resolveServiceLifecycleMetrics({
      id: s.id,
      name: s.name,
      status: s.status,
      region: s.region,
      environment: s.environment,
      computeMode: s.compute_mode,
      ec2InstanceType: s.ec2_instance_type,
      requestedVcpu: s.requested_vcpu != null ? Number(s.requested_vcpu) : undefined,
      requestedMemoryGiB: s.requested_memory_gib != null ? Number(s.requested_memory_gib) : undefined,
      includeDatabase: s.include_database,
      expectedDurationHours: s.expected_duration_hours != null ? Number(s.expected_duration_hours) : undefined,
      estimatedHourlyCostUsd: s.estimated_hourly_cost_usd != null ? Number(s.estimated_hourly_cost_usd) : null,
      estimatedTotalCostUsd: s.estimated_total_cost_usd != null ? Number(s.estimated_total_cost_usd) : null,
      infrastructureStartedAt: s.infrastructure_started_at ?? null,
      infrastructureDecommissionedAt: s.infrastructure_decommissioned_at ?? null,
      terraformModulePath: s.terraform_module_path ?? null,
      templateType: s.template_type ?? null,
      templateName: s.template_name ?? null,
    }, awsTotalUsd);

    if (s.status === 'active') {
      activeServicesCount += 1;
      if (lifecycle.estimatedHourlyCostUsd !== null) {
        hourlyBurnRateUsd += lifecycle.estimatedHourlyCostUsd;
      }
    } else if (s.status === 'decommissioned') {
      decommissionedServicesCount += 1;
    }

    if (lifecycle.estimatedTotalCostUsd !== null) {
      plannedSum += lifecycle.estimatedTotalCostUsd;
      hasPlannedEstimate = true;
    }
    if (lifecycle.ongoingCostUsd !== null) {
      ongoingSum += lifecycle.ongoingCostUsd;
      hasOngoingCost = true;
    }
    if (lifecycle.finalCostUsd !== null) {
      decommissionedSum += lifecycle.finalCostUsd;
      hasDecommissionedCost = true;
    }
    if (lifecycle.effectiveCostUsd !== null) {
      trackedSum += lifecycle.effectiveCostUsd;
      hasTrackedCost = true;
    }

    for (const bucket of lifecycle.monthlyEstimatedBuckets) {
      estimatedTrendMap[bucket.month] = (estimatedTrendMap[bucket.month] || 0) + bucket.amountUsd;
      if (bucket.month === currentMonthStr) {
        currentMonthAccruedSum += bucket.amountUsd;
        hasCurrentMonthAccrued = true;
      }
    }
    for (const item of lifecycle.estimatedServiceBreakdown) {
      estimatedMixMap[item.serviceName] = (estimatedMixMap[item.serviceName] || 0) + item.amountUsd;
    }

    return {
      serviceId: s.id,
      serviceName: s.name,
      status: s.status ?? null,
      region: s.region ?? null,
      computeMode: s.compute_mode ?? null,
      ec2InstanceType: s.ec2_instance_type ?? null,
      totalUsd: awsTotalUsd,
      estimatedHourlyCostUsd: lifecycle.estimatedHourlyCostUsd,
      estimatedTotalCostUsd: lifecycle.estimatedTotalCostUsd,
      ongoingCostUsd: lifecycle.ongoingCostUsd,
      finalCostUsd: lifecycle.finalCostUsd,
      effectiveCostUsd: lifecycle.effectiveCostUsd,
      expectedDurationHours: lifecycle.expectedDurationHours,
      actualRuntimeHours: lifecycle.actualRuntimeHours,
      costSource: lifecycle.costSource,
    };
  }));

  const estimatedMonthlyTrend = Object.entries(estimatedTrendMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, amount]) => ({
      month,
      amountUsd: roundCurrency(amount, 2),
    }));

  const estimatedServiceMix = Object.entries(estimatedMixMap)
    .map(([serviceName, amount]) => ({
      serviceName,
      amountUsd: roundCurrency(amount, 2),
    }))
    .sort((a, b) => b.amountUsd - a.amountUsd);

  const roundedHourlyBurn = roundCurrency(hourlyBurnRateUsd, 4);

  return {
    hasAwsData,
    totalCostUsd,
    monthlyCostUsd: currentMonthCost,
    estimatedTotalPlannedUsd: hasPlannedEstimate ? roundCurrency(plannedSum, 2) : null,
    ongoingCostUsd: hasOngoingCost ? roundCurrency(ongoingSum, 2) : null,
    decommissionedTotalCostUsd: hasDecommissionedCost ? roundCurrency(decommissionedSum, 2) : null,
    totalTrackedCostUsd: hasAwsData
      ? totalCostUsd
      : (hasTrackedCost ? roundCurrency(trackedSum, 2) : null),
    monthlyTrackedCostUsd: currentMonthCost !== null
      ? currentMonthCost
      : (hasCurrentMonthAccrued ? roundCurrency(currentMonthAccruedSum, 2) : null),
    hourlyBurnRateUsd: roundedHourlyBurn,
    projectedMonthlyBurnUsd: roundCurrency(hourlyBurnRateUsd * 730, 2),
    activeServicesCount,
    decommissionedServicesCount,
    servicesCount: services.rows.length,
    servicesCosts,
    monthlyTrend,
    estimatedMonthlyTrend,
    estimatedServiceMix,
  };
}

/**
 * Upsert cost record idempotently.
 */
export async function upsertCostRecord(input: RecordCostInput) {
  const result = await query<CostRecordRow>(
    `INSERT INTO cost_records (service_id, period_start, period_end, amount_usd, currency, aws_resource_ids, aws_service_costs, synced_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, NOW())
     ON CONFLICT (service_id, period_start, period_end)
     DO UPDATE SET
       amount_usd = EXCLUDED.amount_usd,
       currency = EXCLUDED.currency,
       aws_resource_ids = EXCLUDED.aws_resource_ids,
       aws_service_costs = EXCLUDED.aws_service_costs,
       synced_at = NOW()
     RETURNING *`,
    [
      input.serviceId,
      input.periodStart,
      input.periodEnd,
      input.amountUsd,
      input.currency || 'USD',
      JSON.stringify(input.awsServices || []),
      JSON.stringify(input.awsServiceCosts || []),
    ],
  );

  return formatCostRecord(result.rows[0]);
}

/**
 * Worker: sync daily costs from AWS Cost Explorer.
 */
export async function syncDailyCosts() {
  const client = new AwsCostExplorerClient();
  const today = new Date();
  const lookbackStart = new Date(Date.now() - 14 * 24 * 3600 * 1000);
  const startDate = lookbackStart.toISOString().split('T')[0];
  const endDate = today.toISOString().split('T')[0];

  const items = await client.fetchCostsByService(startDate, endDate);

  if (items.length > 0) {
    const dailyServiceCosts = new Map<string, {
      serviceId: string;
      periodStart: string;
      periodEnd: string;
      amountUsd: number;
      awsServices: Set<string>;
      awsServiceCosts: Map<string, number>;
    }>();
    for (const item of items) {
      const key = `${item.serviceId}:${item.periodStart}:${item.periodEnd}`;
      const current = dailyServiceCosts.get(key) ?? {
        serviceId: item.serviceId,
        periodStart: item.periodStart,
        periodEnd: item.periodEnd,
        amountUsd: 0,
        awsServices: new Set<string>(),
        awsServiceCosts: new Map<string, number>(),
      };
      current.amountUsd += item.amountUsd;
      if (item.awsService) {
        current.awsServices.add(item.awsService);
        current.awsServiceCosts.set(
          item.awsService,
          (current.awsServiceCosts.get(item.awsService) ?? 0) + item.amountUsd,
        );
      }
      dailyServiceCosts.set(key, current);
    }

    let syncedCount = 0;
    for (const dailyCost of dailyServiceCosts.values()) {
      try {
        await upsertCostRecord({
          serviceId: dailyCost.serviceId,
          periodStart: dailyCost.periodStart,
          periodEnd: dailyCost.periodEnd,
          amountUsd: dailyCost.amountUsd,
          currency: 'USD',
          awsServices: [...dailyCost.awsServices],
          awsServiceCosts: [...dailyCost.awsServiceCosts].map(([serviceName, amountUsd]) => ({
            serviceName,
            amountUsd,
          })),
        });
        syncedCount += 1;
      } catch (err: any) {
        if (err?.code === '23503' || err?.code === '22P02') {
          logger.debug({ serviceId: dailyCost.serviceId, code: err.code }, 'Skipping Cost Explorer record for unknown or deleted service');
          continue;
        }
        throw err;
      }
    }
    logger.info({ count: syncedCount }, 'Synced AWS Cost Explorer records');
    return syncedCount;
  }

  return 0;
}
