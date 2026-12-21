import { describe, it, expect, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import GameScreen from '../../screens/GameScreen';
import { SettingsProvider } from '../../context/SettingsContext';
import { createEmptyStats } from '../storage';
import { createInitialX01State, applyDartThrow } from '../x01Engine';
import type { SpielerProfil, X01Config } from '../../types';

const samplePlayers: SpielerProfil[] = [
  { id: 1, name: 'Alice', statistiken: createEmptyStats() },
  { id: 2, name: 'Bob', statistiken: createEmptyStats() },
];

const config501: X01Config = {
  mode: 501,
  legsToWin: 3,
  outMode: 'double',
  inMode: 'straight',
};

describe('GameScreen ergonomic polish & checkout pills', () => {
  it('renders outer spacing, active player, waiting opponent, and checkout pills on finish score', () => {
    const finishConfig: X01Config = {
      mode: 301,
      legsToWin: 3,
      outMode: 'double',
      inMode: 'straight',
      playerStartingScores: { 1: 170, 2: 170 },
    };
    const state = createInitialX01State(samplePlayers, finishConfig);

    const html = renderToStaticMarkup(
      <SettingsProvider>
        <GameScreen
          players={samplePlayers}
          config={finishConfig}
          initialEngineState={state}
          onRecordMatch={vi.fn()}
          onGameEnd={vi.fn()}
          onBack={vi.fn()}
        />
      </SettingsProvider>
    );

    expect(html).toContain('h-[100dvh]');
    expect(html).toContain('p-3 lg:p-4');
    expect(html).toContain('Alice');
    expect(html).toContain('Bob');
    expect(html).toContain('170');
    // Checkout pill tokens for 170 -> T20, T20, Bull
    expect(html).toContain('T20');
    expect(html).toContain('Bull');
    expect(html).toContain('Checkout');
  });

  it('displays last turn total prominently after a completed 3-dart visit', () => {
    let state = createInitialX01State(samplePlayers, config501);
    // Alice throws 180 (T20, T20, T20) -> turn advances to Bob
    state = applyDartThrow(state, 20, 'T', true);
    state = applyDartThrow(state, 20, 'T', true);
    state = applyDartThrow(state, 20, 'T', true);

    // Bob throws 85 (T20, S20, S5) -> turn advances back to Alice
    state = applyDartThrow(state, 20, 'T', true);
    state = applyDartThrow(state, 20, 'S', true);
    state = applyDartThrow(state, 5, 'S', true);

    const html = renderToStaticMarkup(
      <SettingsProvider>
        <GameScreen
          players={samplePlayers}
          config={config501}
          initialEngineState={state}
          onRecordMatch={vi.fn()}
          onGameEnd={vi.fn()}
          onBack={vi.fn()}
        />
      </SettingsProvider>
    );

    expect(html).toContain('Last Turn');
    expect(html).toContain('180');
    expect(html).toContain('85');
    expect(html).toContain('321'); // Alice remaining (501 - 180)
    expect(html).toContain('416'); // Bob remaining (501 - 85)
  });

  it('displays BUST badge prominently on a busted visit', () => {
    const bustConfig: X01Config = {
      mode: 101,
      legsToWin: 1,
      outMode: 'double',
      inMode: 'straight',
    };
    let state = createInitialX01State(samplePlayers, bustConfig);
    // Alice hits T20 (60 -> 41) then T20 again (bust!)
    state = applyDartThrow(state, 20, 'T', true);
    state = applyDartThrow(state, 20, 'T', true);

    const html = renderToStaticMarkup(
      <SettingsProvider>
        <GameScreen
          players={samplePlayers}
          config={bustConfig}
          initialEngineState={state}
          onRecordMatch={vi.fn()}
          onGameEnd={vi.fn()}
          onBack={vi.fn()}
        />
      </SettingsProvider>
    );

    expect(html).toContain('BUST');
  });
});
