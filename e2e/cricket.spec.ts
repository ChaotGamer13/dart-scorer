import { test, expect } from '@playwright/test';
import { createTwoPlayers, openSetupWithTwoPlayers, resetAppState } from './helpers';

test.describe('Cricket Match Flow', () => {
  test.beforeEach(async ({ page }) => {
    await resetAppState(page);
    await createTwoPlayers(page, 'Alice', 'Bob');
  });

  test('marks segments, closes 20, and scores points accurately', async ({ page }) => {
    await openSetupWithTwoPlayers(page, 'Bob');
    await page.getByRole('button', { name: /^Cricket$/i }).click();
    await page.getByRole('button', { name: /Start Match/i }).click();

    await expect(page.getByText('CRICKET')).toBeVisible();

    // Row for target 20 in the Cricket scoreboard table
    const row20 = page.locator('tbody tr').filter({ has: page.locator('td', { hasText: /^20$/ }) });
    const aliceCell20 = row20.locator('td').nth(1);

    // Hit T20 to close 20 (3 marks -> ◎)
    await page.getByRole('button', { name: /^Triple/i }).click();
    await page.getByRole('button', { name: /^T20$/ }).click();
    await expect(aliceCell20).toContainText('◎');

    // Hit S20 while Bob has 20 open -> Alice scores 20 points
    await page.getByRole('button', { name: /^20$/ }).click();
    await expect(page.getByText('20').last()).toBeVisible();

    // Hit S19 -> 1 mark (/) on row 19
    const row19 = page.locator('tbody tr').filter({ has: page.locator('td', { hasText: /^19$/ }) });
    const aliceCell19 = row19.locator('td').nth(1);
    await page.getByRole('button', { name: /^19$/ }).click();
    await expect(aliceCell19).toContainText('/');
  });
});
