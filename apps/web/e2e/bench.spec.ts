import { expect, test } from '@playwright/test';
import { localBenchToken } from '../src/server/local-settings';

// The staging test bench, driven like the owner will use it (plan F, Step 2): set up a
// store, enrol, sign in, sell, pay, send the same confirmation twice, and cancel.

test('sells 3 × 50.00 for 150.00, and a doubled confirmation issues one invoice', async ({
  page,
}) => {
  await page.goto('/bench');
  await page.getByPlaceholder('رمز التجهيز').fill(localBenchToken);
  await page.getByRole('button', { name: 'جهّز متجرًا تجريبيًا' }).click();
  await expect(page.getByText('تجهيز متجر تجريبي → 201')).toBeVisible();

  await page.getByRole('button', { name: 'سجّل الجهاز وادخل' }).click();
  await expect(page.getByText('دخول الكاشير → 201')).toBeVisible();

  await page.getByLabel('الكمية: صنف بسعر 50.00').fill('3');
  await page.getByRole('button', { name: 'أنشئ عملية البيع' }).click();
  await expect(page.getByText('"payableHalalas": 15000').first()).toBeVisible();

  await page.getByRole('button', { name: 'أرسل التأكيد مرتين معًا' }).click();
  const replies = page.getByText('تأكيد مكرر بنفس المفتاح → 201');
  await expect(replies).toHaveCount(2);
  await expect(page.getByText('"number": 1,')).toHaveCount(2);
});

test('a cancelled sale cannot be paid', async ({ page }) => {
  await page.goto('/bench');
  await page.getByPlaceholder('رمز التجهيز').fill(localBenchToken);
  await page.getByRole('button', { name: 'جهّز متجرًا تجريبيًا' }).click();
  await expect(page.getByText('تجهيز متجر تجريبي → 201')).toBeVisible();
  await page.getByRole('button', { name: 'سجّل الجهاز وادخل' }).click();
  await expect(page.getByText('دخول الكاشير → 201')).toBeVisible();
  await page.getByLabel('الكمية: ماء').fill('2');
  await page.getByRole('button', { name: 'أنشئ عملية البيع' }).click();
  await expect(page.getByText('إنشاء عملية بيع → 201')).toBeVisible();

  await page.getByRole('button', { name: 'ألغِ العملية' }).click();
  await expect(page.getByText('إلغاء العملية → 200')).toBeVisible();
  await page.getByRole('button', { name: 'ادفع نقدًا' }).click();

  await expect(page.getByText('"code": "SALE_NOT_OPEN"')).toBeVisible();
});

test('refuses to set up a store without the setup token', async ({ request }) => {
  const reply = await request.post('/api/bench/setup', {
    headers: { 'idempotency-key': '00000000-0000-4000-8000-000000000001' },
  });

  expect(reply.status()).toBe(401);
});
