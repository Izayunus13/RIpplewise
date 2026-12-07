import { expect, type Page } from '@playwright/test';

const PROJECT = 'demo-ripplewise';
export const PASSWORD = 'ripple-test-123';

/** Wipe Auth + Firestore emulator state so every test starts from zero. */
export async function resetEmulators() {
  await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`, { method: 'DELETE' });
  await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`, { method: 'DELETE' });
}

export const uniqueEmail = () => `e2e-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;

/** Create an email/password user directly in the Auth emulator. */
export async function createUser(email: string, password = PASSWORD) {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  expect(res.ok).toBe(true);
}

export async function signUp(page: Page, email = uniqueEmail()) {
  await page.goto('/en/sign-up');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page).toHaveURL(/\/en\/onboarding/);
  return email;
}

const submit = (page: Page) => page.locator('main form button[type=submit]').click();

/** Walk onboarding in English with an income of 3,000 and an optional Food budget, skipping goal + push. */
export async function onboard(page: Page, { income = '3000', foodBudget = '' } = {}) {
  await signUp(page);
  await expect(page.getByRole('heading', { name: 'Choose your language' })).toBeVisible();
  await submit(page);
  await expect(page.getByRole('heading', { name: 'Currency and time zone' })).toBeVisible();
  await page.getByLabel('Currency').selectOption('USD');
  await submit(page);
  await page.getByLabel('Income per cycle').fill(income);
  await submit(page);
  await expect(page.getByRole('heading', { name: 'Categories and budgets' })).toBeVisible();
  if (foodBudget) await page.getByLabel(/Food & drinks/).fill(foodBudget);
  await submit(page);
  await page.getByRole('button', { name: 'Skip' }).click(); // goal
  await page.getByRole('button', { name: 'Skip' }).click(); // notifications
  await expect(page).toHaveURL(/\/en\/dashboard/);
}

/** Open the Add sheet from the bottom-nav FAB and save one expense. */
export async function addExpense(page: Page, amount: string, category = 'Food & drinks') {
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Add transaction' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add transaction' });
  await expect(sheet).toBeVisible();
  await sheet.getByLabel('Amount', { exact: true }).fill(amount);
  await sheet.getByRole('radio', { name: category }).check({ force: true }); // visually-hidden radio inside the tile
  await sheet.getByRole('button', { name: 'Save' }).click();
  await expect(sheet).toBeHidden();
}
