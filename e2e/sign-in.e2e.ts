import { expect, test } from '@playwright/test';
import { createUser, PASSWORD, resetEmulators, uniqueEmail } from './helpers';

test.beforeEach(resetEmulators);

test('signed-out visitors are sent to sign-in', async ({ page }) => {
  await page.goto('/en/dashboard');
  await expect(page).toHaveURL(/\/en\/sign-in\?next=%2Fdashboard/);
});

test('wrong password shows an inline error', async ({ page }) => {
  const email = uniqueEmail();
  await createUser(email);
  await page.goto('/en/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill('not-the-password');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('That email and password don’t match.');
});

test('a new user signs in and lands in onboarding', async ({ page }) => {
  const email = uniqueEmail();
  await createUser(email);
  await page.goto('/en/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/en\/onboarding/);
});
