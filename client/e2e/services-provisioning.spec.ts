import { test, expect } from '@playwright/test';

test.describe('End-to-End: Services and Platform Navigation', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem('scape_authenticated', '1');
    });

    await page.route('**/auth/refresh', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ accessToken: 'mock-e2e-token' }),
      });
    });

    await page.route('**/users/me', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'e2e-user',
          email: 'e2e@scape.dev',
        }),
      });
    });

    await page.route('**/health/metrics', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          status: 'healthy',
          uptimeMs: 3600000,
          uptimeFormatted: '1h 0m',
          timestamp: new Date().toISOString(),
          platform: {
            services: { total: 1, active: 1, pending: 0, failed: 0 },
            deployments: { total: 2, activeJobs: 0, successRate: 100, recentDeployments: [] },
            cost: { totalSpendUsd: 12.5 },
            infrastructure: {
              database: 'healthy',
              api: 'healthy',
              provisioningQueue: 'operational',
              costSync: 'scheduled',
            },
          },
        }),
      });
    });

    await page.route('**/costs/summary', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          hasAwsData: true,
          totalCostUsd: 12.5,
          monthlyCostUsd: 12.5,
          servicesCount: 1,
          servicesCosts: [
            { serviceId: 'svc-1', serviceName: 'orders-api', totalUsd: 12.5 },
          ],
          monthlyTrend: [{ month: '2026-12', amountUsd: 12.5 }],
        }),
      });
    });

    await page.route('**/services', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'svc-1',
            name: 'orders-api',
            ownerId: 'e2e-user',
            templateId: 'tpl-1',
            templateName: 'Node.js API',
            status: 'active',
            region: 'ap-south-1',
            environment: 'development',
            repositoryUrl: 'https://github.com/acme/orders-api',
            serviceEndpoint: null,
            computeMode: 'fargate',
            requestedVcpu: 0.5,
            requestedMemoryGiB: 1,
            expectedDurationHours: 24,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ]),
      });
    });

    await page.route('**/templates', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'tpl-1',
            name: 'Node.js API',
            description: 'Node.js API service',
            cloudProvider: 'aws',
            resourceTypes: ['ECS', 'RDS'],
            templateType: 'nodejs-api',
            isActive: true,
            createdAt: new Date().toISOString(),
          },
        ]),
      });
    });

    await page.route('**/audit-logs**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([]),
      });
    });
  });

  test('authenticated user can navigate between Dashboard, Catalog, Cost, and Settings views', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByText('Infrastructure Command')).toBeVisible();
    await expect(page.getByText('Ready to deploy')).toBeVisible();

    await page.getByRole('link', { name: 'Service Catalog' }).click();
    await expect(page).toHaveURL(/.*\/services/);
    await expect(page.getByRole('link', { name: 'orders-api', exact: true })).toBeVisible();

    await page.getByRole('link', { name: 'Cost Dashboard' }).click();
    await expect(page).toHaveURL(/.*\/costs/);

    await page.getByRole('link', { name: 'Settings' }).click();
    await expect(page).toHaveURL(/.*\/settings/);
    await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  });
});
