import { expect, test } from '@playwright/test';
import { addExpense, onboard, resetEmulators } from './helpers';

test.beforeEach(resetEmulators);

test('the add form warns before an expense breaks today’s safe amount', async ({ page }) => {
  await onboard(page, { income: '300' });
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Add transaction' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add transaction' });
  await sheet.getByLabel('Amount', { exact: true }).fill('250');
  await expect(sheet.getByText('Over today’s safe amount')).toBeVisible();
});

test('budget warnings appear at 80 % and 100 %', async ({ page }) => {
  await onboard(page, { foodBudget: '100' });
  await addExpense(page, '85');
  await page.goto('/en/budgets');
  const food = page.getByRole('listitem').filter({ hasText: 'Food & drinks' });
  await expect(food.getByText('Careful')).toBeVisible();

  await page.goto('/en/dashboard');
  await addExpense(page, '20');
  await page.goto('/en/budgets');
  await expect(food.getByText('Over budget')).toBeVisible();
});
