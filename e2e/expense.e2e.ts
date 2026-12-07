import { expect, test } from '@playwright/test';
import { addExpense, onboard, resetEmulators } from './helpers';

test.beforeEach(resetEmulators);

test('adding an expense from the FAB updates the dashboard and activity', async ({ page }) => {
  await onboard(page);
  await addExpense(page, '12.50');
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();

  const recent = page.getByRole('region', { name: 'Recent activity' });
  await expect(recent.getByText('$12.50')).toBeVisible();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Activity' }).click();
  await expect(page).toHaveURL(/\/en\/transactions/);
  await expect(page.getByText('$12.50')).toBeVisible();
});
