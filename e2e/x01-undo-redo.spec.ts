import { test, expect } from '@playwright/test';
import { createTwoPlayers, openSetupWithTwoPlayers, resetAppState } from './helpers';

test.describe('X01 Match Flow & Multi-Step Undo/Redo', () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await createTwoPlayers(page, 'Alice', 'Bob');
  });

  test('starts a 301 match, records throws, and performs multi-step undo/redo accurately', async ({
    page,
  }) => {
    await openSetupWithTwoPlayers(page, 'Bob');
    await page.getByRole('button', { name: /^301$/ }).click();
    await page.getByRole('button', { name: /Start Match/i }).click();

    // Ensure single-dart input mode is active
    await page.getByRole('button', { name: /^Dart$/i }).click();

    // Desktop hero remaining score displays 301
    const heroRemaining = page.locator('p').filter({ hasText: /^301$/ }).first();
    await expect(heroRemaining).toBeVisible();

    // Throw T20 (60) -> 241 remaining
    await page.getByRole('button', { name: /^Triple/i }).click();
    await page.getByRole('button', { name: /^T20$/ }).click();
    await expect(page.locator('p').filter({ hasText: /^241$/ }).first()).toBeVisible();

    // Throw S20 (20) -> 221 remaining
    await page.getByRole('button', { name: /^20$/ }).click();
    await expect(page.locator('p').filter({ hasText: /^221$/ }).first()).toBeVisible();

    // Multi-step Undo: 221 -> 241 -> 301
    const undoBtn = page.getByRole('button', { name: /^Undo/i });
    const redoBtn = page.getByRole('button', { name: /^Redo/i });

    await undoBtn.click();
    await expect(page.locator('p').filter({ hasText: /^241$/ }).first()).toBeVisible();

    await undoBtn.click();
    await expect(page.locator('p').filter({ hasText: /^301$/ }).first()).toBeVisible();

    // Multi-step Redo: 301 -> 241 -> 221
    await redoBtn.click();
    await expect(page.locator('p').filter({ hasText: /^241$/ }).first()).toBeVisible();

    await redoBtn.click();
    await expect(page.locator('p').filter({ hasText: /^221$/ }).first()).toBeVisible();
  });
});
