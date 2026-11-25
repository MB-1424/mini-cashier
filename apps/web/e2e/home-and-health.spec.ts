import { expect, test } from '@playwright/test';

test('home page is served in Arabic, right-to-left', async ({ page }) => {
  await page.goto('/');

  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'كاشير' })).toBeVisible();
});

test('health endpoint reports ok with a reachable database and is never cached', async ({
  request,
}) => {
  const response = await request.get('/api/health');

  expect(response.status()).toBe(200);
  expect(response.headers()['cache-control']).toBe('no-store');
  expect(await response.json()).toEqual({
    status: 'ok',
    environment: 'local',
    commit: null,
    database: 'ok',
  });
});

test('every response carries the baseline security headers', async ({ request }) => {
  const response = await request.get('/');

  expect(response.headers()).toMatchObject({
    'strict-transport-security': 'max-age=63072000; includeSubDomains',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "frame-ancestors 'none'",
    'referrer-policy': 'no-referrer',
  });
  expect(response.headers()['x-powered-by']).toBeUndefined();
});
