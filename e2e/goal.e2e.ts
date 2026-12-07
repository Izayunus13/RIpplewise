import { expect, test } from '@playwright/test';
import { onboard, resetEmulators } from './helpers';

test.beforeEach(resetEmulators);

test('creating a goal shows its plan, and a contribution hits the first milestone', async ({ page }) => {
  await onboard(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Goals' }).click();
  await page.getByRole('button', { name: 'New goal' }).first().click();

  const sheet = page.getByRole('dialog', { name: 'New goal' });
  await sheet.getByLabel('Name').fill('New bike');
  await sheet.getByLabel('Target amount').fill('400');
  const in90Days = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  await sheet.getByLabel('Target date').fill(in90Days);
  await expect(sheet.getByText(/a day · .* a week · .* a month/)).toBeVisible();
  await sheet.getByRole('button', { name: 'Create goal' }).click();

  await expect(page).toHaveURL(/\/en\/goals\/[\w-]+$/);
  await expect(page.getByRole('heading', { level: 1, name: 'New bike' })).toBeVisible();

  await page.getByLabel('Amount').fill('100');
  await page.getByRole('button', { name: 'Add contribution' }).click();
  await expect(page.getByRole('status').filter({ hasText: '25% reached' })).toBeVisible();
  await expect(page.getByRole('list', { name: 'Milestones' }).getByText('reached', { exact: true })).toHaveCount(1);
});
