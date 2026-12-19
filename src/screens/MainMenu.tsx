import React from 'react';
import { useSettings } from '../hooks/useSettings';
import { BotIcon, GameIcon, ProfileIcon, SettingsIcon } from '../components/MenuIcons';

interface MainMenuProps {
  onNavigate: (screen: 'setup' | 'bot-setup' | 'profiles' | 'settings') => void;
  resumableMatchLabel?: string | null;
  onResumeMatch?: () => void;
  onDiscardMatch?: () => void;
}

const MenuTile: React.FC<{
  onClick: () => void;
  title: string;
  subtitle: string;
  tag: string;
  icon: React.ReactNode;
}> = ({ onClick, title, subtitle, tag, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full min-h-[140px] terminal-panel hover:border-accent hover:bg-surface rounded-lg p-5 text-left flex flex-col justify-between gap-4 transition-colors group"
  >
    <div className="flex items-center justify-between w-full">
      <div className="w-8 h-8 text-accent">{icon}</div>
      <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted border border-line px-2 py-0.5 rounded">
        {tag}
      </span>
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

  const handleNavigation = (screen: 'setup' | 'bot-setup' | 'profiles' | 'settings') => {
    playSound('click', 'ui');
    onNavigate(screen);
  };

  return (
    <div className="flex-grow flex flex-col items-center justify-center gap-3">
      {resumableMatchLabel && onResumeMatch && onDiscardMatch && (
        <div className="w-full max-w-4xl terminal-panel border-accent rounded-lg p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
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
              className="flex-1 sm:flex-none min-h-[40px] px-5 rounded-md bg-board-green hover:bg-board-green-hover text-xs font-bold uppercase tracking-wider text-sisal transition-colors"
            >
              Fortsetzen
            </button>
          </div>
        </div>
      )}
      <div className="w-full max-w-4xl grid grid-cols-1 sm:grid-cols-2 gap-3">
        <MenuTile
          onClick={() => handleNavigation('setup')}
          icon={<GameIcon />}
          tag="Match"
          title="Spiel starten"
          subtitle="X01 (101–701), Legs, Double/Master-Out & Cricket"
        />
        <MenuTile
          onClick={() => handleNavigation('bot-setup')}
          icon={<BotIcon />}
          tag="Solo"
          title="Bot-Training"
          subtitle="Match gegen KI-Gegner mit Ziel-Average (Ø 25–110)"
        />
        <MenuTile
          onClick={() => handleNavigation('profiles')}
          icon={<ProfileIcon />}
          tag="Daten"
          title="Profile & Statistiken"
          subtitle="Spieler verwalten, 3-Dart-Avg, Checkout-% & Verlauf"
        />
        <MenuTile
          onClick={() => handleNavigation('settings')}
          icon={<SettingsIcon />}
          tag="System"
          title="Einstellungen & Backup"
          subtitle="Theme, Eingabemodus, Audio & JSON Export/Import"
        />
      </div>
    </div>
  );
};

export default MainMenu;
