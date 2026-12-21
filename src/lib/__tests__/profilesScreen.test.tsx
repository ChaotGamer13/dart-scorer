import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ProfileManager from '../../screens/ProfileManager';
import { SettingsProvider } from '../../context/SettingsContext';
import { createEmptyStats } from '../storage';
import { PLAYER_CARD_ACCENT_PALETTE } from '../playerProfileMeta';
import type { SpielerProfil } from '../../types';

const samplePlayers: SpielerProfil[] = [
  {
    id: 1,
    name: 'Alice Wonder',
    nickname: 'The Ace',
    statistiken: {
      ...createEmptyStats(),
      gespielteSpiele: 12,
      gewonneneSpiele: 8,
      threeDartAverage: 72.4,
      checkoutQuote: 38,
      anzahl180er: 5,
    },
  },
  {
    id: 2,
    name: 'Bob Bullseye',
    avatarIcon: 'crown',
    statistiken: {
      ...createEmptyStats(),
      gespielteSpiele: 6,
      gewonneneSpiele: 3,
      threeDartAverage: 58.1,
      checkoutQuote: 24,
      anzahl180er: 1,
    },
  },
];

describe('ProfileManager & PlayerCard rendering', () => {
  it('renders multiple players with distinct accents, KPI boxes, and action buttons', () => {
    const html = renderToStaticMarkup(
      <SettingsProvider>
        <ProfileManager
          players={samplePlayers}
          onAddPlayer={vi.fn(() => null)}
          onUpdatePlayer={vi.fn(() => null)}
          onDeletePlayer={vi.fn()}
          onViewStats={vi.fn()}
          onBack={vi.fn()}
        />
      </SettingsProvider>
    );

    expect(html).toContain('setup-shell');
    expect(html).toContain('Alice Wonder');
    expect(html).toContain('The Ace');
    expect(html).toContain('AW'); // Initials badge for player without custom avatar icon
    expect(html).toContain('Bob Bullseye');

    // Distinct accent colors from the curated palette
    expect(html).toContain(PLAYER_CARD_ACCENT_PALETTE[0]);
    expect(html).toContain(PLAYER_CARD_ACCENT_PALETTE[1]);

    // Core KPIs
    expect(html).toContain('3-Dart Avg');
    expect(html).toContain('Checkout %');
    expect(html).toContain('180s');
    expect(html).toContain('72.4');
    expect(html).toContain('38%');
    expect(html).toContain('58.1');

    // Actions & accessible labels
    expect(html).toContain('View statistics');
    expect(html).toContain('Edit profile');
    expect(html).toContain('Delete profile');
  });
});
