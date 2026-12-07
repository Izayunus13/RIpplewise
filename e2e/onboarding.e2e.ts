import { expect, test } from '@playwright/test';
import { resetEmulators, signUp } from './helpers';

test.beforeEach(resetEmulators);

// Steps after the switch use structural selectors: the Indonesian copy belongs to the translation workstream.
const submit = (page: import('@playwright/test').Page) => page.locator('main form button[type=submit]').click();

test('switching language mid-onboarding moves the app to that locale and resumes after reload', async ({ page }) => {
  await signUp(page);
  await page.getByRole('searchbox').fill('indo');
  await page.getByRole('radio', { name: /Bahasa Indonesia/ }).check({ force: true });
  await submit(page);

  await expect(page).toHaveURL(/\/id\/onboarding/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'id');
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2');

  await submit(page); // currency + timezone (defaults: IDR from localeMeta, browser zone)
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');

  await page.reload(); // state lives in profile.onboarding.step
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '3');

  await page.locator('input[inputmode=decimal]').first().fill('5000000');
  await submit(page); // income
  await submit(page); // categories (no budgets)
  // Nav order is Back, Skip, submit: the last plain button is Skip.
  await page.locator('main form button[type=button]').last().click(); // goal → skip
  await expect(page.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '6');
  await page.locator('main form button[type=button]').last().click(); // notifications → skip
  await expect(page).toHaveURL(/\/id\/dashboard/);
});

test('back returns to the previous step', async ({ page }) => {
  await signUp(page);
  await submit(page);
  await expect(page.getByRole('heading', { name: 'Currency and time zone' })).toBeVisible();
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
});
