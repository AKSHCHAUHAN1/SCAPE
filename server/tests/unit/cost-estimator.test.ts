import { describe, expect, it, vi } from 'vitest';

const { pricingSend } = vi.hoisted(() => ({
  pricingSend: vi.fn(),
}));

vi.mock('@aws-sdk/client-pricing', () => ({
  PricingClient: vi.fn().mockImplementation(() => ({ send: pricingSend })),
  GetProductsCommand: vi.fn().mockImplementation((input) => input),
}));

import {
  estimateReferenceServiceCost,
  estimateServiceCost,
  getPricingEstimateFailureMessage,
} from '../../src/modules/cost/cost-estimator.js';

describe('estimateServiceCost()', () => {
  it('explains how to resolve AWS Pricing API access denial without exposing AWS error details', () => {
    expect(getPricingEstimateFailureMessage(Object.assign(new Error('sensitive role details'), {
      name: 'AccessDeniedException',
    }))).toContain('CostExplorerReadRole includes pricing:GetProducts');
    expect(getPricingEstimateFailureMessage(Object.assign(new Error('internal response'), {
      name: 'ThrottlingException',
    }))).not.toContain('internal response');
  });

  it('calculates a planned Fargate estimate from AWS on-demand rates', async () => {
    const makeProduct = (attributes: Record<string, string>, price: string, description: string) => JSON.stringify({
      product: { attributes },
      terms: {
        OnDemand: {
          term: {
            priceDimensions: {
              rate: { unit: 'Hrs', description, beginRange: '0', pricePerUnit: { USD: price } },
            },
          },
        },
      },
    });
    pricingSend.mockImplementation((command: { ServiceCode: string }) => {
      if (command.ServiceCode === 'AmazonECS') {
        return Promise.resolve({
          PriceList: [
            makeProduct({ regionCode: 'ap-south-1', usagetype: 'APS1-Fargate-vCPU-Hours:perCPU' }, '0.10', 'Fargate vCPU Hours'),
            makeProduct({ regionCode: 'ap-south-1', usagetype: 'APS1-Fargate-GB-Hours' }, '0.01', 'Fargate memory GB Hours'),
          ],
        });
      }
      if (command.ServiceCode === 'AmazonRDS') {
        return Promise.resolve({
          PriceList: [makeProduct({
            regionCode: 'ap-south-1',
            instanceType: 'db.t3.micro',
            databaseEngine: 'PostgreSQL',
            deploymentOption: 'Single-AZ',
          }, '0.05', 'RDS instance hours')],
        });
      }
      return Promise.resolve({
        PriceList: [makeProduct({
          regionCode: 'ap-south-1',
          productFamily: 'Load Balancer',
          loadBalancerType: 'Application',
        }, '0.02', 'Application Load Balancer hours')],
      });
    });

    const result = await estimateServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/nodejs-api',
      computeMode: 'fargate',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      expectedDurationHours: 10,
    });

    expect(result.hourlyEstimateUsd).toBe(0.13);
    expect(result.totalEstimateUsd).toBe(1.3);
    expect(result.includedResources).toContain('One Linux Fargate task');
  });

  it('does not present variable static-site charges as a fixed estimate', async () => {
    const result = await estimateServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/static-frontend',
      computeMode: 'fargate',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      expectedDurationHours: 24,
    });

    expect(result.available).toBe(false);
    expect(result.hourlyEstimateUsd).toBeNull();
    expect(result.totalEstimateUsd).toBeNull();
    expect(result.message).toMatch(/storage, requests, and data transfer/i);
  });

  it('supports python-api with RDS and container-api without RDS by default', async () => {
    const makeProduct = (attributes: Record<string, string>, price: string, description: string) => JSON.stringify({
      product: { attributes },
      terms: {
        OnDemand: {
          term: {
            priceDimensions: {
              rate: { unit: 'Hrs', description, beginRange: '0', pricePerUnit: { USD: price } },
            },
          },
        },
      },
    });
    pricingSend.mockImplementation((command: { ServiceCode: string }) => {
      if (command.ServiceCode === 'AmazonECS') {
        return Promise.resolve({
          PriceList: [
            makeProduct({ regionCode: 'ap-south-1', usagetype: 'APS1-Fargate-vCPU-Hours:perCPU' }, '0.10', 'Fargate vCPU Hours'),
            makeProduct({ regionCode: 'ap-south-1', usagetype: 'APS1-Fargate-GB-Hours' }, '0.01', 'Fargate memory GB Hours'),
          ],
        });
      }
      if (command.ServiceCode === 'AmazonRDS') {
        return Promise.resolve({
          PriceList: [makeProduct({
            regionCode: 'ap-south-1',
            instanceType: 'db.t3.micro',
            databaseEngine: 'PostgreSQL',
            deploymentOption: 'Single-AZ',
          }, '0.05', 'RDS instance hours')],
        });
      }
      return Promise.resolve({
        PriceList: [makeProduct({
          regionCode: 'ap-south-1',
          productFamily: 'Load Balancer',
          loadBalancerType: 'Application',
        }, '0.02', 'Application Load Balancer hours')],
      });
    });

    const pythonResult = await estimateServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/python-api',
      computeMode: 'fargate',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      expectedDurationHours: 10,
    });
    expect(pythonResult.hourlyEstimateUsd).toBe(0.13);
    expect(pythonResult.includedResources).toContain('One db.t3.micro PostgreSQL RDS instance');

    const containerResult = await estimateServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/container-api',
      computeMode: 'fargate',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      expectedDurationHours: 10,
    });
    expect(containerResult.hourlyEstimateUsd).toBe(0.08);
    expect(containerResult.includedResources).not.toContain('One db.t3.micro PostgreSQL RDS instance');
  });

  it('rejects unsupported infrastructure modules instead of returning a zero estimate', async () => {
    await expect(estimateServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/unknown',
      computeMode: 'fargate',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      expectedDurationHours: 24,
    })).rejects.toThrow('A cost estimate is not available');
  });

  it('sizes RDS baseline to db.t3.small for production and db.t3.micro for development', () => {
    const devEstimate = estimateReferenceServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/nodejs-api',
      environment: 'development',
      computeMode: 'ec2',
      ec2InstanceType: 't3.small',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      includeDatabase: true,
      expectedDurationHours: 10,
    });
    const prodEstimate = estimateReferenceServiceCost({
      region: 'ap-south-1',
      modulePath: 'terraform/modules/nodejs-api',
      environment: 'production',
      computeMode: 'ec2',
      ec2InstanceType: 't3.small',
      requestedVcpu: 0.5,
      requestedMemoryGiB: 1,
      includeDatabase: true,
      expectedDurationHours: 10,
    });

    expect(devEstimate.includedResources).toContain('One db.t3.micro PostgreSQL RDS instance');
    expect(prodEstimate.includedResources).toContain('One db.t3.small PostgreSQL RDS instance');
    expect(prodEstimate.hourlyEstimateUsd).toBeGreaterThan(devEstimate.hourlyEstimateUsd);
  });
});
