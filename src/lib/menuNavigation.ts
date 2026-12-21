import type { TranslationKey } from '../i18n/en';

export type AppScreen =
  | 'welcome'
  | 'main'
  | 'training'
  | 'profiles'
  | 'settings'
  | 'setup'
  | 'bot-setup'
  | 'checkout-trainer'
  | 'bobs27'
  | 'jdc'
  | 'custom-segment'
  | 'tournament'
  | 'game'
  | 'stats';

export type MainMenuTarget = 'setup' | 'tournament' | 'training' | 'profiles' | 'settings';

export type TrainingMenuTarget =
  | 'bot-setup'
  | 'checkout-trainer'
  | 'bobs27'
  | 'jdc'
  | 'custom-segment';

export type MenuShortcutKey = '1' | '2' | '3' | '4' | '5';

export interface MenuEntry<TTarget extends string> {
  target: TTarget;
  shortcut: MenuShortcutKey;
  titleKey: TranslationKey;
  tagKey: TranslationKey;
}

export const MAIN_MENU_ENTRIES: readonly MenuEntry<MainMenuTarget>[] = [
  { target: 'setup', shortcut: '1', titleKey: 'menu.play.title', tagKey: 'menu.play.tag' },
  {
    target: 'tournament',
    shortcut: '2',
    titleKey: 'menu.tournament.title',
    tagKey: 'menu.tournament.tag',
  },
  {
    target: 'training',
    shortcut: '3',
    titleKey: 'menu.training.title',
    tagKey: 'menu.training.tag',
  },
  {
    target: 'profiles',
    shortcut: '4',
    titleKey: 'menu.profiles.title',
    tagKey: 'menu.profiles.tag',
  },
  {
    target: 'settings',
    shortcut: '5',
    titleKey: 'menu.settings.title',
    tagKey: 'menu.settings.tag',
  },
] as const;

export const TRAINING_MENU_ENTRIES: readonly MenuEntry<TrainingMenuTarget>[] = [
  { target: 'bot-setup', shortcut: '1', titleKey: 'menu.bot.title', tagKey: 'menu.bot.tag' },
  {
    target: 'checkout-trainer',
    shortcut: '2',
    titleKey: 'menu.trainer.title',
    tagKey: 'menu.trainer.tag',
  },
  { target: 'bobs27', shortcut: '3', titleKey: 'menu.bobs27.title', tagKey: 'menu.bobs27.tag' },
  { target: 'jdc', shortcut: '4', titleKey: 'menu.jdc.title', tagKey: 'menu.jdc.tag' },
  {
    target: 'custom-segment',
    shortcut: '5',
    titleKey: 'menu.customSegment.title',
    tagKey: 'menu.customSegment.tag',
  },
] as const;

export function resolveMainMenuShortcut(key: string): MainMenuTarget | null {
  const entry = MAIN_MENU_ENTRIES.find((item) => item.shortcut === key);
  return entry ? entry.target : null;
}

export function resolveTrainingMenuShortcut(key: string): TrainingMenuTarget | null {
  const entry = TRAINING_MENU_ENTRIES.find((item) => item.shortcut === key);
  return entry ? entry.target : null;
}

export function getEscapeTargetScreen(currentScreen: AppScreen): AppScreen | null {
  switch (currentScreen) {
    case 'stats':
      return 'profiles';
    case 'bot-setup':
    case 'checkout-trainer':
    case 'bobs27':
    case 'jdc':
    case 'custom-segment':
      return 'training';
    case 'training':
    case 'setup':
    case 'tournament':
    case 'profiles':
    case 'settings':
      return 'main';
    default:
      return null;
  }
}
