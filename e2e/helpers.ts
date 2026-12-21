import { Page, expect } from '@playwright/test';

/**
 * Starts every E2E test with a completely clean localStorage state.
 */
export async function resetAppState(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(() => {
    window.localStorage.clear();
  });
  await page.reload();
}

/**
 * Creates the initial profile on WelcomeScreen, then adds a second player via Profiles & Stats.
 */
export async function createTwoPlayers(
  page: Page,
  player1 = 'Alice',
  player2 = 'Bob'
): Promise<void> {
  await expect(page.getByRole('heading', { name: 'First Player Profile' })).toBeVisible();
  await page.getByPlaceholder('Enter player name').fill(player1);
  await page.getByRole('button', { name: /Create Profile/i }).click();

  await expect(page.getByRole('heading', { name: 'Ready to throw.' })).toBeVisible();

  await page.getByRole('button', { name: /Profiles & Stats/i }).click();
  await expect(page.getByRole('heading', { name: 'Player Profiles' })).toBeVisible();
  await page.getByPlaceholder('New player name').fill(player2);
  await page.getByRole('button', { name: /^Add$/i }).click();
  await expect(page.getByRole('heading', { name: player2 })).toBeVisible();

  await page.getByRole('button', { name: /Menu/i }).click();
  await expect(page.getByRole('heading', { name: 'Ready to throw.' })).toBeVisible();
}

/**
 * Opens Match Configuration and selects the second player alongside the first.
 */
export async function openSetupWithTwoPlayers(
  page: Page,
  player2 = 'Bob'
): Promise<void> {
  await page.getByRole('button', { name: /Start Match/i }).click();
  await expect(page.getByRole('heading', { name: 'Match Configuration' })).toBeVisible();
  await page.getByRole('button', { name: new RegExp(`^${player2}\\b`) }).click();
}
