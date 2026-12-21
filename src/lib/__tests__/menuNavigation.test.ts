import { describe, it, expect } from 'vitest';
import {
  MAIN_MENU_ENTRIES,
  TRAINING_MENU_ENTRIES,
  getEscapeTargetScreen,
  resolveMainMenuShortcut,
  resolveTrainingMenuShortcut,
} from '../menuNavigation';

describe('menuNavigation', () => {
  it('defines 5 main menu entries in pyramid order with shortcuts 1-5', () => {
    expect(MAIN_MENU_ENTRIES.map((e) => [e.shortcut, e.target])).toEqual([
      ['1', 'setup'],
      ['2', 'tournament'],
      ['3', 'training'],
      ['4', 'profiles'],
      ['5', 'settings'],
    ]);
  });

  it('defines 5 training submenu entries in order with shortcuts 1-5', () => {
    expect(TRAINING_MENU_ENTRIES.map((e) => [e.shortcut, e.target])).toEqual([
      ['1', 'bot-setup'],
      ['2', 'checkout-trainer'],
      ['3', 'bobs27'],
      ['4', 'jdc'],
      ['5', 'custom-segment'],
    ]);
  });

  it('resolves main menu keyboard shortcuts 1-5 and ignores other keys', () => {
    expect(resolveMainMenuShortcut('1')).toBe('setup');
    expect(resolveMainMenuShortcut('2')).toBe('tournament');
    expect(resolveMainMenuShortcut('3')).toBe('training');
    expect(resolveMainMenuShortcut('4')).toBe('profiles');
    expect(resolveMainMenuShortcut('5')).toBe('settings');

    expect(resolveMainMenuShortcut('0')).toBeNull();
    expect(resolveMainMenuShortcut('6')).toBeNull();
    expect(resolveMainMenuShortcut('7')).toBeNull();
    expect(resolveMainMenuShortcut('8')).toBeNull();
    expect(resolveMainMenuShortcut('9')).toBeNull();
    expect(resolveMainMenuShortcut('a')).toBeNull();
  });

  it('resolves training submenu keyboard shortcuts 1-5 and ignores other keys', () => {
    expect(resolveTrainingMenuShortcut('1')).toBe('bot-setup');
    expect(resolveTrainingMenuShortcut('2')).toBe('checkout-trainer');
    expect(resolveTrainingMenuShortcut('3')).toBe('bobs27');
    expect(resolveTrainingMenuShortcut('4')).toBe('jdc');
    expect(resolveTrainingMenuShortcut('5')).toBe('custom-segment');

    expect(resolveTrainingMenuShortcut('0')).toBeNull();
    expect(resolveTrainingMenuShortcut('6')).toBeNull();
    expect(resolveTrainingMenuShortcut('9')).toBeNull();
    expect(resolveTrainingMenuShortcut('Escape')).toBeNull();
  });

  it('resolves Escape back-navigation from training modes to training and from training to main', () => {
    expect(getEscapeTargetScreen('bot-setup')).toBe('training');
    expect(getEscapeTargetScreen('checkout-trainer')).toBe('training');
    expect(getEscapeTargetScreen('bobs27')).toBe('training');
    expect(getEscapeTargetScreen('jdc')).toBe('training');
    expect(getEscapeTargetScreen('custom-segment')).toBe('training');

    expect(getEscapeTargetScreen('training')).toBe('main');
    expect(getEscapeTargetScreen('setup')).toBe('main');
    expect(getEscapeTargetScreen('tournament')).toBe('main');
    expect(getEscapeTargetScreen('profiles')).toBe('main');
    expect(getEscapeTargetScreen('settings')).toBe('main');

    expect(getEscapeTargetScreen('stats')).toBe('profiles');
    expect(getEscapeTargetScreen('main')).toBeNull();
    expect(getEscapeTargetScreen('game')).toBeNull();
    expect(getEscapeTargetScreen('welcome')).toBeNull();
  });
});
