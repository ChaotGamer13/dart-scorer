import React, { useEffect } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useIsDesktop } from '../hooks/usePlatform';
import { BotIcon, GameIcon, ProfileIcon, SettingsIcon, TargetIcon } from '../components/MenuIcons';

interface MainMenuProps {
  onNavigate: (
    screen: 'setup' | 'bot-setup' | 'checkout-trainer' | 'profiles' | 'settings'
  ) => void;
  resumableMatchLabel?: string | null;
  onResumeMatch?: () => void;
  onDiscardMatch?: () => void;
}

const MenuTile: React.FC<{
  onClick: () => void;
  title: string;
  subtitle: string;
  tag: string;
  shortcut?: string;
  icon: React.ReactNode;
}> = ({ onClick, title, subtitle, tag, shortcut, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full min-h-[144px] terminal-panel hover:border-accent hover:bg-surface active:scale-[0.99] rounded-lg p-5 text-left flex flex-col justify-between gap-4 transition-all duration-150 group focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent"
  >
    <div className="flex items-center justify-between w-full">
      <div className="w-9 h-9 text-accent transition-transform duration-150 group-hover:scale-110">
        {icon}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted border border-line px-2 py-0.5 rounded">
          {tag}
        </span>
        {shortcut && <span className="kbd-badge">{shortcut}</span>}
      </div>
    </div>
    <div>
      <p className="text-lg font-black text-ink group-hover:text-accent transition-colors">
        {title}
      </p>
      <p className="text-xs text-ink-muted mt-0.5">{subtitle}</p>
    </div>
  </button>
);

const MainMenu: React.FC<MainMenuProps> = ({
  onNavigate,
  resumableMatchLabel,
  onResumeMatch,
  onDiscardMatch,
}) => {
  const { playSound } = useSettings();
  const isDesktop = useIsDesktop();

  const handleNavigation = (
    screen: 'setup' | 'bot-setup' | 'checkout-trainer' | 'profiles' | 'settings'
  ) => {
    playSound('click', 'ui');
    onNavigate(screen);
  };

  // Desktop keyboard-first navigation: 1-5 open menu items, Enter resumes active match
  useEffect(() => {
    if (!isDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      if (e.key === '1') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('setup');
      } else if (e.key === '2') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('bot-setup');
      } else if (e.key === '3') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('checkout-trainer');
      } else if (e.key === '4') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('profiles');
      } else if (e.key === '5') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('settings');
      } else if (e.key === 'Enter' && resumableMatchLabel && onResumeMatch) {
        e.preventDefault();
        playSound('click', 'ui');
        onResumeMatch();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesktop, onNavigate, onResumeMatch, playSound, resumableMatchLabel]);

  return (
    <div className="flex-grow flex flex-col items-center justify-center gap-3 animate-panel-enter">
      {resumableMatchLabel && onResumeMatch && onDiscardMatch && (
        <div className="w-full max-w-5xl terminal-panel border-accent bg-accent/5 rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-accent">
              Laufendes Match gefunden
            </p>
            <p className="text-sm font-bold text-ink mt-0.5">{resumableMatchLabel}</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                playSound('click', 'ui');
                onDiscardMatch();
              }}
              className="flex-1 sm:flex-none min-h-[40px] px-4 rounded-md border border-line bg-surface hover:bg-surface-hover text-xs font-bold uppercase tracking-wider text-ink-muted transition-colors"
            >
              Verwerfen
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('click', 'ui');
                onResumeMatch();
              }}
              className="flex-1 sm:flex-none min-h-[40px] px-5 rounded-md bg-board-green hover:bg-board-green-hover text-xs font-bold uppercase tracking-wider text-sisal flex items-center justify-center gap-2 transition-colors"
            >
              <span>Fortsetzen</span>
              {isDesktop && <span className="kbd-badge">↵</span>}
            </button>
          </div>
        </div>
      )}
      <div className="w-full max-w-5xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        <MenuTile
          onClick={() => handleNavigation('setup')}
          icon={<GameIcon />}
          tag="Match"
          shortcut={isDesktop ? '1' : undefined}
          title="Spiel starten"
          subtitle="X01 (101–701), Legs, Double/Master-Out & Cricket"
        />
        <MenuTile
          onClick={() => handleNavigation('bot-setup')}
          icon={<BotIcon />}
          tag="Solo"
          shortcut={isDesktop ? '2' : undefined}
          title="Bot-Training"
          subtitle="Match gegen KI-Gegner mit Ziel-Average (Ø 25–110)"
        />
        <MenuTile
          onClick={() => handleNavigation('checkout-trainer')}
          icon={<TargetIcon />}
          tag="Training"
          shortcut={isDesktop ? '3' : undefined}
          title="Checkout-Trainer"
          subtitle="Finish-Training (41–170), Streak & Quote"
        />
        <MenuTile
          onClick={() => handleNavigation('profiles')}
          icon={<ProfileIcon />}
          tag="Daten"
          shortcut={isDesktop ? '4' : undefined}
          title="Profile & Statistiken"
          subtitle="Spieler, 3-Dart-Avg, Cricket-MPR & Match-Historie"
        />
        <MenuTile
          onClick={() => handleNavigation('settings')}
          icon={<SettingsIcon />}
          tag="System"
          shortcut={isDesktop ? '5' : undefined}
          title="Einstellungen & Speicher"
          subtitle={
            isDesktop
              ? 'SQLite-Ordner, Backups, Theme, Audio & Skalierung'
              : 'Theme, Eingabemodus, Audio & JSON Export/Import'
          }
        />
      </div>
    </div>
  );
};

export default MainMenu;
