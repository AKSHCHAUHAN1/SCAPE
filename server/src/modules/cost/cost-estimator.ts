import {
  GetProductsCommand,
  PricingClient,
  type Filter,
} from '@aws-sdk/client-pricing';
import { STSClient, AssumeRoleCommand } from '@aws-sdk/client-sts';
import { config } from '../../config/index.js';
import { logger } from '../../utils/logger.js';
import { getEnvironmentProfile, type ServiceEnvironment } from '../services/environment-profiles.js';

interface PricingProduct {
  product?: {
    attributes?: Record<string, string>;
  };
  terms?: {
    OnDemand?: Record<string, {
      priceDimensions?: Record<string, {
        unit?: string;
        description?: string;
        beginRange?: string;
        pricePerUnit?: Record<string, string>;
      }>;
    }>;
  };
}

export interface ServiceCostEstimateInput {
  region: string;
  modulePath: string;
  environment?: ServiceEnvironment;
  computeMode: 'fargate' | 'ec2';
  ec2InstanceType?: string;
  requestedVcpu: number;
  requestedMemoryGiB: number;
  includeDatabase?: boolean;
  expectedDurationHours: number;
}

export interface ServiceCostEstimate {
  available: boolean;
  currency: 'USD';
  expectedDurationHours: number;
  hourlyEstimateUsd: number | null;
  totalEstimateUsd: number | null;
  includedResources: string[];
  exclusions: string[];
  message: string;
  pricedAt: string | null;
}

let pricingClientPromise: Promise<PricingClient> | undefined;
let pricingClientExpiresAt = 0;
const productCache = new Map<string, { expiresAt: number; products: PricingProduct[] }>();
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CLIENT_REFRESH_BUFFER_MS = 5 * 60 * 1000;

export function getPricingEstimateFailureMessage(error: unknown): string {
  const pricingError = error as { name?: unknown; message?: unknown } | null;
  const errorName = typeof pricingError?.name === 'string' ? pricingError.name : '';
  const errorMessage = typeof pricingError?.message === 'string' ? pricingError.message : '';

  if (errorName === 'AccessDeniedException' || errorName === 'AccessDenied') {
    return 'AWS denied access to the Pricing API. Re-apply the SCAPE foundation IAM policy so CostExplorerReadRole includes pricing:GetProducts, then retry.';
  }
  if (
    errorMessage.startsWith('AWS Price List returned no ')
    || errorMessage === 'AWS Price List did not contain a matching hourly on-demand rate.'
  ) {
    return errorMessage;
  }
  return 'Could not retrieve current AWS Pricing data. Check the configured AWS cost role and Pricing API access, then retry.';
}

async function getPricingClient(): Promise<PricingClient> {
  if (!pricingClientPromise || Date.now() >= pricingClientExpiresAt - CLIENT_REFRESH_BUFFER_MS) {
    const pendingClient = (async () => {
      if (config.aws.costExplorerRoleArn) {
        const sts = new STSClient({ region: config.aws.region });
        const response = await sts.send(new AssumeRoleCommand({
          RoleArn: config.aws.costExplorerRoleArn,
          RoleSessionName: 'scape-price-estimate',
          DurationSeconds: 1800,
        }));
        if (!response.Credentials) {
          throw new Error('AWS pricing role returned no credentials.');
        }
        pricingClientExpiresAt = response.Credentials.Expiration
          ? response.Credentials.Expiration.getTime()
          : Date.now() + 25 * 60 * 1000;
        return new PricingClient({
          region: 'us-east-1',
          credentials: {
            accessKeyId: response.Credentials.AccessKeyId!,
            secretAccessKey: response.Credentials.SecretAccessKey!,
            sessionToken: response.Credentials.SessionToken,
          },
        });
      }
      pricingClientExpiresAt = Number.MAX_SAFE_INTEGER;
      if (config.nodeEnv === 'production') {
        throw new Error('AWS_COST_EXPLORER_ROLE_ARN must be configured for cost estimates.');
      }
      return new PricingClient({ region: 'us-east-1' });
    })();
    pricingClientPromise = pendingClient.catch((error: unknown) => {
      pricingClientPromise = undefined;
      pricingClientExpiresAt = 0;
      throw error;
    });
  }
  return pricingClientPromise;
}

async function getProducts(serviceCode: string, filters: Filter[]): Promise<PricingProduct[]> {
  const cacheKey = `${serviceCode}:${JSON.stringify(filters)}`;
  const cached = productCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.products;

  const client = await getPricingClient();
  const products: PricingProduct[] = [];
  let nextToken: string | undefined;
  do {
    const response = await client.send(new GetProductsCommand({
      ServiceCode: serviceCode,
      Filters: filters,
      FormatVersion: 'aws_v1',
      MaxResults: 100,
      NextToken: nextToken,
    }));
    for (const product of response.PriceList ?? []) {
      products.push(JSON.parse(product) as PricingProduct);
    }
    nextToken = response.NextToken;
  } while (nextToken);

  if (products.length === 0) {
    throw new Error(`AWS Price List returned no ${serviceCode} products for the selected configuration.`);
  }
  productCache.set(cacheKey, { expiresAt: Date.now() + CACHE_TTL_MS, products });
  return products;
}

function termMatch(field: string, value: string): Filter {
  return { Type: 'TERM_MATCH', Field: field, Value: value };
}

function findHourlyPrice(
  products: PricingProduct[],
  matches: (attributes: Record<string, string>) => boolean = () => true,
  descriptionIncludes?: string,
): number {
  const rates: number[] = [];
  for (const product of products) {
    const attributes = product.product?.attributes ?? {};
    if (!matches(attributes)) continue;
    for (const term of Object.values(product.terms?.OnDemand ?? {})) {
      for (const dimension of Object.values(term.priceDimensions ?? {})) {
        const unit = dimension.unit?.toLowerCase() ?? '';
        if (!unit.includes('hour') && !['hr', 'hrs'].includes(unit)) continue;
        if (descriptionIncludes && !dimension.description?.toLowerCase().includes(descriptionIncludes.toLowerCase())) continue;
        const price = Number(dimension.pricePerUnit?.USD);
        if (Number.isFinite(price) && price > 0 && (dimension.beginRange === undefined || dimension.beginRange === '0')) {
          rates.push(price);
        }
      }
    }
  }
  if (rates.length === 0) throw new Error('AWS Price List did not contain a matching hourly on-demand rate.');
  return Math.min(...rates);
}

async function getEc2Rate(region: string, instanceType: string): Promise<number> {
  const products = await getProducts('AmazonEC2', [
    termMatch('regionCode', region),
    termMatch('instanceType', instanceType),
    termMatch('operatingSystem', 'Linux'),
    termMatch('tenancy', 'Shared'),
    termMatch('preInstalledSw', 'NA'),
    termMatch('capacitystatus', 'Used'),
  ]);
  return findHourlyPrice(products, (attributes) =>
    attributes.regionCode === region
    && attributes.instanceType === instanceType
    && attributes.operatingSystem === 'Linux'
    && attributes.tenancy === 'Shared'
    && attributes.preInstalledSw === 'NA'
    && attributes.capacitystatus === 'Used');
}

async function getRdsRate(region: string, instanceClass: 'db.t3.micro' | 'db.t3.small' = 'db.t3.micro'): Promise<number> {
  const products = await getProducts('AmazonRDS', [
    termMatch('regionCode', region),
    termMatch('instanceType', instanceClass),
    termMatch('databaseEngine', 'PostgreSQL'),
    termMatch('deploymentOption', 'Single-AZ'),
  ]);
  return findHourlyPrice(products, (attributes) =>
    attributes.regionCode === region
    && attributes.instanceType === instanceClass
    && attributes.databaseEngine === 'PostgreSQL'
    && attributes.deploymentOption === 'Single-AZ');
}

async function getApplicationLoadBalancerRate(region: string): Promise<number> {
  const products = await getProducts('AWSELB', [
    termMatch('regionCode', region),
    termMatch('productFamily', 'Load Balancer'),
  ]);
  return findHourlyPrice(
    products,
    (attributes) => attributes.regionCode === region
      && attributes.productFamily === 'Load Balancer'
      && /application/i.test(attributes.loadBalancerType ?? ''),
    'application',
  );
}

async function getFargateRate(region: string, resource: 'vCPU' | 'GB'): Promise<number> {
  const products = await getProducts('AmazonECS', [
    termMatch('regionCode', region),
    termMatch('operatingSystem', 'Linux'),
  ]);
  const usage = resource === 'vCPU' ? 'fargate-vcpu-hours' : 'fargate-gb-hours';
  const matchingProducts = products.filter((product) =>
    (product.product?.attributes?.usagetype ?? '').toLowerCase().includes(usage));
  return findHourlyPrice(matchingProducts);
}

export interface CostComponentRate {
  serviceName: string;
  hourlyUsd: number;
}

export interface LifecycleCostProfile {
  available: boolean;
  source: 'aws_pricing_api' | 'reference_baseline';
  hourlyEstimateUsd: number;
  totalEstimateUsd: number;
  components: CostComponentRate[];
  includedResources: string[];
}

const REFERENCE_EC2_HOURLY_USD: Record<string, number> = {
  't3.micro': 0.0104,
  't3.small': 0.0208,
  't3.medium': 0.0416,
  't3.large': 0.0832,
  't3.xlarge': 0.1664,
  't3.2xlarge': 0.3328,
  'm6i.large': 0.096,
  'm8i.large': 0.1008,
  'm8i.xlarge': 0.2016,
  'c6i.large': 0.085,
  'c7i.large': 0.0893,
  'c7i.xlarge': 0.1785,
  'r6i.large': 0.126,
  'r7i.large': 0.1323,
  'r7i.xlarge': 0.2646,
  'i3.large': 0.156,
  'i4i.large': 0.172,
  'g4dn.xlarge': 0.526,
  'g5.xlarge': 1.006,
};

const REFERENCE_ALB_HOURLY_USD = 0.0225;
const REFERENCE_RDS_HOURLY_USD: Record<'db.t3.micro' | 'db.t3.small', number> = {
  'db.t3.micro': 0.017,
  'db.t3.small': 0.034,
};
const REFERENCE_STATIC_HOURLY_USD = 1.5 / 730; // ~$1.50/mo S3 static website baseline

function getReferenceEc2HourlyUsd(instanceType: string | undefined, vcpu: number, memoryGiB: number): number {
  const key = (instanceType || 't3.small').trim().toLowerCase();
  if (key in REFERENCE_EC2_HOURLY_USD) {
    return REFERENCE_EC2_HOURLY_USD[key];
  }
  return Math.max(0.0104, vcpu * 0.02 + memoryGiB * 0.005);
}

/**
 * Deterministic AWS on-demand reference rates when the Pricing API IAM action
 * (`pricing:GetProducts`) is not granted or reachable.
 */
export function estimateReferenceServiceCost(input: ServiceCostEstimateInput): LifecycleCostProfile {
  if (input.modulePath.endsWith('/static-frontend')) {
    const hourly = Number(REFERENCE_STATIC_HOURLY_USD.toFixed(6));
    return {
      available: true,
      source: 'reference_baseline',
      hourlyEstimateUsd: hourly,
      totalEstimateUsd: Number((hourly * input.expectedDurationHours).toFixed(2)),
      components: [{ serviceName: 'Amazon S3 Website Hosting', hourlyUsd: hourly }],
      includedResources: ['Amazon S3 static website bucket', 'Public S3 website HTTP endpoint'],
    };
  }

  const includesDatabase = input.includeDatabase ?? !input.modulePath.endsWith('/container-api');
  const envProfile = getEnvironmentProfile(input.environment);
  const rdsInstanceClass = envProfile.rdsInstanceClass;
  const computeHourly = input.computeMode === 'ec2'
    ? getReferenceEc2HourlyUsd(input.ec2InstanceType, input.requestedVcpu, input.requestedMemoryGiB)
    : input.requestedVcpu * 0.04048 + input.requestedMemoryGiB * 0.004445;

  const components: CostComponentRate[] = [
    {
      serviceName: input.computeMode === 'ec2' ? 'Amazon EC2' : 'Amazon ECS Fargate',
      hourlyUsd: Number(computeHourly.toFixed(6)),
    },
    {
      serviceName: 'Elastic Load Balancing',
      hourlyUsd: REFERENCE_ALB_HOURLY_USD,
    },
    ...(includesDatabase
      ? [{ serviceName: 'Amazon RDS PostgreSQL', hourlyUsd: REFERENCE_RDS_HOURLY_USD[rdsInstanceClass] }]
      : []),
  ];

  const hourlyEstimateUsd = Number(components.reduce((sum, c) => sum + c.hourlyUsd, 0).toFixed(6));
  const totalEstimateUsd = Number((hourlyEstimateUsd * input.expectedDurationHours).toFixed(2));

  return {
    available: true,
    source: 'reference_baseline',
    hourlyEstimateUsd,
    totalEstimateUsd,
    components,
    includedResources: [
      input.computeMode === 'ec2' ? `One ${input.ec2InstanceType ?? 't3.small'} EC2 instance` : 'One Linux Fargate task',
      ...(includesDatabase ? [`One ${rdsInstanceClass} PostgreSQL RDS instance`] : []),
      'One Application Load Balancer',
    ],
  };
}

/**
 * Resolve a service's hourly/total estimate using AWS Pricing API first and
 * falling back to deterministic AWS on-demand reference rates when unavailable.
 */
export async function resolveLifecycleCostProfile(
  input: ServiceCostEstimateInput,
): Promise<LifecycleCostProfile> {
  const reference = estimateReferenceServiceCost(input);

  try {
    const live = await estimateServiceCost(input);
    if (live.available && live.hourlyEstimateUsd !== null && live.totalEstimateUsd !== null) {
      const refTotal = reference.hourlyEstimateUsd || 1;
      const scale = live.hourlyEstimateUsd / refTotal;
      return {
        available: true,
        source: 'aws_pricing_api',
        hourlyEstimateUsd: live.hourlyEstimateUsd,
        totalEstimateUsd: live.totalEstimateUsd,
        components: reference.components.map((item) => ({
          serviceName: item.serviceName,
          hourlyUsd: Number((item.hourlyUsd * scale).toFixed(6)),
        })),
        includedResources: live.includedResources,
      };
    }
  } catch {
    // Fall back to deterministic AWS reference rates when Pricing API cannot be called
  }

  return reference;
}

export async function estimateServiceCost(input: ServiceCostEstimateInput): Promise<ServiceCostEstimate> {
  const base = {
    currency: 'USD' as const,
    expectedDurationHours: input.expectedDurationHours,
    includedResources: [] as string[],
    exclusions: [
      'Storage (including RDS and EBS), data transfer, request volume, backups, logs, and taxes are excluded.',
      'AWS Cost Explorer billed totals can arrive later than the usage date.',
    ],
  };

  if (input.modulePath.endsWith('/static-frontend')) {
    return {
      ...base,
      available: false,
      hourlyEstimateUsd: null,
      totalEstimateUsd: null,
      message: 'Static hosting charges depend on storage, requests, and data transfer; this template has no reliable fixed hourly estimate.',
      pricedAt: null,
    };
  }
  const supportedApiModules = ['/nodejs-api', '/python-api', '/container-api'];
  if (!supportedApiModules.some((suffix) => input.modulePath.endsWith(suffix))) {
    throw new Error('A cost estimate is not available for this infrastructure template.');
  }
  const includesDatabase = input.includeDatabase ?? !input.modulePath.endsWith('/container-api');
  const envProfile = getEnvironmentProfile(input.environment);
  const rdsInstanceClass = envProfile.rdsInstanceClass;

  let prices: number[];
  try {
    const rateRequests: Promise<number>[] = [
      input.computeMode === 'ec2'
        ? getEc2Rate(input.region, input.ec2InstanceType ?? 't3.small')
        : Promise.all([
            getFargateRate(input.region, 'vCPU'),
            getFargateRate(input.region, 'GB'),
          ]).then(([vcpuRate, memoryRate]) =>
            vcpuRate * input.requestedVcpu + memoryRate * input.requestedMemoryGiB),
      getApplicationLoadBalancerRate(input.region),
    ];
    if (includesDatabase) {
      rateRequests.push(getRdsRate(input.region, rdsInstanceClass));
    }
    prices = await Promise.all(rateRequests);
  } catch (error) {
    logger.error({ err: error, region: input.region, computeMode: input.computeMode }, 'AWS Pricing estimate failed');
    throw new Error(getPricingEstimateFailureMessage(error));
  }
  const hourlyEstimateUsd = prices.reduce((sum, price) => sum + price, 0);

  return {
    ...base,
    available: true,
    hourlyEstimateUsd: Number(hourlyEstimateUsd.toFixed(6)),
    totalEstimateUsd: Number((hourlyEstimateUsd * input.expectedDurationHours).toFixed(2)),
    includedResources: [
      input.computeMode === 'ec2' ? `One ${input.ec2InstanceType ?? 't3.small'} EC2 instance` : 'One Linux Fargate task',
      ...(includesDatabase ? [`One ${rdsInstanceClass} PostgreSQL RDS instance`] : []),
      'One Application Load Balancer',
    ],
    message: `Estimated fixed baseline for ${input.expectedDurationHours} hours. The estimate assumes one running application task and uses current AWS on-demand list rates; variable charges are not included.`,
    pricedAt: new Date().toISOString(),
  };
}
