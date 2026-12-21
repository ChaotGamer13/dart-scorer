import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import GameSetup from '../../screens/GameSetup';
import CheckoutTrainerScreen from '../../screens/CheckoutTrainerScreen';
import { SettingsProvider } from '../../context/SettingsContext';
import { createEmptyStats } from '../storage';
import type { SpielerProfil } from '../../types';

const samplePlayers: SpielerProfil[] = [
  { id: 1, name: 'Alice', statistiken: createEmptyStats() },
  { id: 2, name: 'Bob', statistiken: createEmptyStats() },
];

describe('setup screens rendering & plain-text labels', () => {
  it('renders GameSetup with plain-text mode and Out/In rule labels', () => {
    const html = renderToStaticMarkup(
      <SettingsProvider>
        <GameSetup allPlayers={samplePlayers} onStartGame={vi.fn()} onBack={vi.fn()} />
      </SettingsProvider>
    );

    expect(html).toContain('setup-shell');
    expect(html).toContain('Around the Clock');
    expect(html).toContain('Shanghai');
    expect(html).toContain('Killer');
    expect(html).toContain('Halve-It');

    expect(html).toContain('Double-Out');
    expect(html).toContain('Straight-Out');
    expect(html).toContain('Master-Out');
    expect(html).toContain('Straight-In');
    expect(html).toContain('Double-In');

    // No cryptic abbreviated mode button text
    expect(html).not.toContain('>ATC<');
    expect(html).not.toContain('>SHG<');
    expect(html).not.toContain('>KLR<');
    expect(html).not.toContain('>HLV<');
  });

  it('renders CheckoutTrainerScreen setup view cleanly with fluid WQHD container', () => {
    const html = renderToStaticMarkup(
      <SettingsProvider>
        <CheckoutTrainerScreen onBack={vi.fn()} />
      </SettingsProvider>
    );

    expect(html).toContain('setup-shell');
    expect(html).toContain('Checkout Trainer');
    expect(html).toContain('Double-Out');
    expect(html).toContain('Master-Out');
  });
});
