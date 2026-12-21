import { test, expect } from '@playwright/test';
import { resetAppState } from './helpers';

test.describe('Profiles & Settings Persistence', () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
  });

  test('creates & edits a profile (name/nickname) and persists EN/DE language & Dark/Light theme', async ({
    page,
  }) => {
    // Initial profile creation
    await page.getByPlaceholder('Enter player name').fill('Alice');
    await page.getByRole('button', { name: /Create Profile/i }).click();
    await expect(page.getByRole('heading', { name: 'Ready to throw.' })).toBeVisible();

    // Edit profile name & nickname
    await page.getByRole('button', { name: /Profiles & Stats/i }).click();
    await page.getByRole('button', { name: 'Edit profile' }).click();

    await page.locator('#edit-player-name').fill('Alicia');
    await page.locator('#edit-player-nickname').fill('The Ace');
    await page.getByRole('button', { name: /^Save$/i }).click();

    await expect(page.getByRole('heading', { name: 'Alicia' })).toBeVisible();
    await expect(page.getByText(/The Ace/)).toBeVisible();

    // Navigate to Settings and switch language (EN -> DE) and theme (Dark -> Light)
    await page.getByRole('button', { name: /Menu/i }).click();
    await page.getByRole('button', { name: /Settings & Storage/i }).click();

    await page.getByRole('button', { name: 'Deutsch (DE)' }).click();
    await expect(page.getByRole('heading', { name: 'System & Einstellungen' })).toBeVisible();

    await page.getByRole('button', { name: /Sisal/i }).click();
    await expect(page.locator('html')).toHaveClass(/light/);

    // Reload and verify language, theme, and edited profile all persisted
    await page.reload();
    await expect(page.locator('html')).toHaveClass(/light/);
    await expect(page.getByRole('heading', { name: 'Bereit zum Anwurf.' })).toBeVisible();

    await page.getByRole('button', { name: /Profile & Statistiken/i }).click();
    await expect(page.getByRole('heading', { name: 'Alicia' })).toBeVisible();
    await expect(page.getByText(/The Ace/)).toBeVisible();
  });

  test('navigates Main Menu -> Training submenu -> back to Main Menu', async ({ page }) => {
    await page.getByPlaceholder('Enter player name').fill('Alice');
    await page.getByRole('button', { name: /Create Profile/i }).click();
    await expect(page.getByRole('heading', { name: 'Ready to throw.' })).toBeVisible();

    await page.getByRole('button', { name: /Training/i }).click();
    await expect(page.getByRole('heading', { name: 'Training' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Bot Training/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /Checkout Trainer/i })).toBeVisible();

    await page.getByRole('button', { name: /Menu/i }).click();
    await expect(page.getByRole('heading', { name: 'Ready to throw.' })).toBeVisible();
  });
});
