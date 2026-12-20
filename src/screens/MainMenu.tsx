import React, { useEffect } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useIsDesktop } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import { BotIcon, GameIcon, ProfileIcon, SettingsIcon, TargetIcon } from '../components/MenuIcons';

interface MainMenuProps {
  onNavigate: (
    screen:
      | 'setup'
      | 'bot-setup'
      | 'checkout-trainer'
      | 'bobs27'
      | 'jdc'
      | 'custom-segment'
      | 'tournament'
      | 'profiles'
      | 'settings'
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
  featured?: boolean;
  icon: React.ReactNode;
}> = ({ onClick, title, subtitle, tag, shortcut, featured = false, icon }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full ${
      featured ? 'min-h-[168px] lg:min-h-[210px] p-6 lg:p-7' : 'min-h-[132px] lg:min-h-[168px] p-5 lg:p-6'
    } terminal-panel hover:border-accent hover:bg-surface active:scale-[0.99] rounded-xl text-left flex flex-col justify-between gap-4 transition-all duration-150 group focus:outline-none focus:border-accent focus:ring-1 focus:ring-accent`}
  >
    <div className="flex items-center justify-between w-full">
      <div
        className={`${
          featured ? 'w-11 h-11' : 'w-9 h-9'
        } text-accent transition-transform duration-150 group-hover:scale-110`}
      >
        {icon}
      </div>
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-widest text-ink-muted border border-line bg-surface px-2 py-0.5 rounded">
          {tag}
        </span>
        {shortcut && <span className="kbd-badge">{shortcut}</span>}
      </div>
    </div>
    <div>
      <p
        className={`${
          featured ? 'text-xl' : 'text-lg'
        } font-black text-ink group-hover:text-accent transition-colors`}
      >
        {title}
      </p>
      <p className="text-xs sm:text-sm text-ink-muted mt-1 leading-relaxed">{subtitle}</p>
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
  const { t } = useI18n();

  const handleNavigation = (
    screen:
      | 'setup'
      | 'bot-setup'
      | 'checkout-trainer'
      | 'bobs27'
      | 'jdc'
      | 'custom-segment'
      | 'tournament'
      | 'profiles'
      | 'settings'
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
        onNavigate('bobs27');
      } else if (e.key === '5') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('jdc');
      } else if (e.key === '6') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('profiles');
      } else if (e.key === '7') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('settings');
      } else if (e.key === '8') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('custom-segment');
      } else if (e.key === '9') {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate('tournament');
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
    <div className="flex-1 flex flex-col justify-center w-full max-w-7xl mx-auto gap-5 lg:gap-6 animate-panel-enter py-2 lg:py-4">
      {/* Dashboard intro header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-line pb-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-accent">
            {t('menu.dashboardTag')}
          </p>
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-ink mt-0.5">
            {t('menu.dashboardTitle')}
          </h2>
          <p className="text-xs sm:text-sm text-ink-muted mt-1">{t('menu.dashboardSubtitle')}</p>
        </div>
      </div>

      {resumableMatchLabel && onResumeMatch && onDiscardMatch && (
        <div className="w-full terminal-panel border-accent bg-accent/10 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-accent">
              {t('menu.resumeLabel')}
            </p>
            <p className="text-sm sm:text-base font-bold text-ink mt-0.5">{resumableMatchLabel}</p>
          </div>
          <div className="flex gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                playSound('click', 'ui');
                onDiscardMatch();
              }}
              className="flex-1 sm:flex-none min-h-[42px] px-4 rounded-md border border-line bg-surface hover:bg-surface-hover text-xs font-bold uppercase tracking-wider text-ink-muted transition-colors"
            >
              {t('common.discard')}
            </button>
            <button
              type="button"
              onClick={() => {
                playSound('click', 'ui');
                onResumeMatch();
              }}
              className="flex-1 sm:flex-none min-h-[42px] px-6 rounded-md bg-board-green hover:bg-board-green-hover text-xs font-bold uppercase tracking-wider text-sisal flex items-center justify-center gap-2 transition-colors"
            >
              <span>{t('common.resume')}</span>
              {isDesktop && <span className="kbd-badge">↵</span>}
            </button>
          </div>
        </div>
      )}

      {/* Primary play & training row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <MenuTile
          featured
          onClick={() => handleNavigation('setup')}
          icon={<GameIcon />}
          tag={t('menu.play.tag')}
          shortcut={isDesktop ? '1' : undefined}
          title={t('menu.play.title')}
          subtitle={t('menu.play.subtitle')}
        />
        <MenuTile
          featured
          onClick={() => handleNavigation('bot-setup')}
          icon={<BotIcon />}
          tag={t('menu.bot.tag')}
          shortcut={isDesktop ? '2' : undefined}
          title={t('menu.bot.title')}
          subtitle={t('menu.bot.subtitle')}
        />
        <MenuTile
          featured
          onClick={() => handleNavigation('checkout-trainer')}
          icon={<TargetIcon />}
          tag={t('menu.trainer.tag')}
          shortcut={isDesktop ? '3' : undefined}
          title={t('menu.trainer.title')}
          subtitle={t('menu.trainer.subtitle')}
        />
      </div>

      {/* Secondary training, data & system row */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <MenuTile
          onClick={() => handleNavigation('bobs27')}
          icon={<TargetIcon />}
          tag={t('menu.bobs27.tag')}
          shortcut={isDesktop ? '4' : undefined}
          title={t('menu.bobs27.title')}
          subtitle={t('menu.bobs27.subtitle')}
        />
        <MenuTile
          onClick={() => handleNavigation('jdc')}
          icon={<TargetIcon />}
          tag={t('menu.jdc.tag')}
          shortcut={isDesktop ? '5' : undefined}
          title={t('menu.jdc.title')}
          subtitle={t('menu.jdc.subtitle')}
        />
        <MenuTile
          onClick={() => handleNavigation('custom-segment')}
          icon={<TargetIcon />}
          tag={t('menu.customSegment.tag')}
          shortcut={isDesktop ? '8' : undefined}
          title={t('menu.customSegment.title')}
          subtitle={t('menu.customSegment.subtitle')}
        />
        <MenuTile
          onClick={() => handleNavigation('tournament')}
          icon={<GameIcon />}
          tag={t('menu.tournament.tag')}
          shortcut={isDesktop ? '9' : undefined}
          title={t('menu.tournament.title')}
          subtitle={t('menu.tournament.subtitle')}
        />
        <MenuTile
          onClick={() => handleNavigation('profiles')}
          icon={<ProfileIcon />}
          tag={t('menu.profiles.tag')}
          shortcut={isDesktop ? '6' : undefined}
          title={t('menu.profiles.title')}
          subtitle={t('menu.profiles.subtitle')}
        />
        <MenuTile
          onClick={() => handleNavigation('settings')}
          icon={<SettingsIcon />}
          tag={t('menu.settings.tag')}
          shortcut={isDesktop ? '7' : undefined}
          title={t('menu.settings.title')}
          subtitle={isDesktop ? t('menu.settings.subtitleDesktop') : t('menu.settings.subtitleWeb')}
        />
      </div>
    </div>
  );
};

export default MainMenu;
