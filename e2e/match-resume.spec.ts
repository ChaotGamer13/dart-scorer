import { test, expect } from '@playwright/test';
import { createTwoPlayers, openSetupWithTwoPlayers, resetAppState } from './helpers';

test.describe('Match Resume Persistence', () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await createTwoPlayers(page, 'Alice', 'Bob');
  });

  test('detects an interrupted match after reload and resumes with exact score', async ({
    page,
  }) => {
    await openSetupWithTwoPlayers(page, 'Bob');
    await page.getByRole('button', { name: /^301$/ }).click();
    await page.getByRole('button', { name: /Start Match/i }).click();

    await page.getByRole('button', { name: /^Dart$/i }).click();

    // Throw T20 (60) -> 241 remaining
    await page.getByRole('button', { name: /^Triple/i }).click();
    await page.getByRole('button', { name: /^T20$/ }).click();
    await expect(page.locator('p').filter({ hasText: /^241$/ }).first()).toBeVisible();

    // Reload browser page — auto-saved match must be detected on MainMenu
    await page.reload();
    await expect(page.getByText('Active Match Found')).toBeVisible();
    await expect(page.getByText(/301.*Alice vs\. Bob/)).toBeVisible();

    await page.getByRole('button', { name: /^Resume/i }).click();

    // Exact score (241) must be restored
    await expect(page.locator('p').filter({ hasText: /^241$/ }).first()).toBeVisible();
  });
});
