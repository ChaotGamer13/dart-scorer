import React, { useEffect } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useIsDesktop } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import {
  MainMenuTarget,
  resolveMainMenuShortcut,
} from '../lib/menuNavigation';
import {
  GameIcon,
  ProfileIcon,
  SettingsIcon,
  TargetIcon,
  TrophyIcon,
} from '../components/MenuIcons';

interface MainMenuProps {
  onNavigate: (screen: MainMenuTarget) => void;
  resumableMatchLabel?: string | null;
  onResumeMatch?: () => void;
  onDiscardMatch?: () => void;
}

const MainMenuTile: React.FC<{
  onClick: () => void;
  title: string;
  shortLabel: string;
  tag: string;
  shortcut?: string;
  icon: React.ReactNode;
  className?: string;
}> = ({ onClick, title, shortLabel, tag, shortcut, icon, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full min-h-[164px] lg:min-h-[208px] xl:min-h-[238px] 2xl:min-h-[272px] p-6 lg:p-8 xl:p-9 terminal-panel hover:border-accent hover:bg-surface active:scale-[0.985] rounded-2xl text-left flex flex-col justify-between gap-6 transition-all duration-150 group focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/40 cursor-pointer ${className}`}
  >
    <div className="flex items-start justify-between w-full gap-3">
      <div className="w-12 h-12 lg:w-14 lg:h-14 xl:w-16 xl:h-16 text-accent transition-transform duration-150 group-hover:scale-110 shrink-0">
        {icon}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-[11px] font-bold uppercase tracking-widest text-ink-muted border border-line bg-surface px-2.5 py-1 rounded-md">
          {tag}
        </span>
        {shortcut && <span className="kbd-badge text-xs px-2 py-0.5">{shortcut}</span>}
      </div>
    </div>

    <div className="min-w-0">
      <p className="text-2xl lg:text-[26px] xl:text-3xl font-black tracking-tight text-ink group-hover:text-accent transition-colors leading-tight">
        {title}
      </p>
      <p className="text-xs lg:text-sm font-semibold uppercase tracking-wider text-ink-muted mt-2">
        {shortLabel}
      </p>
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

  const handleNavigation = (screen: MainMenuTarget) => {
    playSound('click', 'ui');
    onNavigate(screen);
  };

  // Desktop keyboard-first navigation: 1-5 open menu items, Enter resumes active match
  useEffect(() => {
    if (!isDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = resolveMainMenuShortcut(e.key);
      if (target) {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate(target);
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
    <div className="flex-1 flex flex-col justify-center w-full max-w-[1440px] mx-auto gap-6 lg:gap-8 xl:gap-10 animate-panel-enter py-2 lg:py-4">
      {/* Compact dashboard header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-line pb-4 lg:pb-5">
        <div>
          <p className="text-[11px] lg:text-xs font-bold uppercase tracking-widest text-accent">
            {t('menu.dashboardTag')}
          </p>
          <h2 className="text-3xl sm:text-4xl xl:text-5xl font-black tracking-tight text-ink mt-1">
            {t('menu.dashboardTitle')}
          </h2>
          <p className="text-xs sm:text-sm lg:text-base text-ink-muted mt-1.5">
            {t('menu.dashboardSubtitle')}
          </p>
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

      {/* 5-tile pyramid / brick grid: 3 on row 1, 2 centered offset under gaps on row 2 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 lg:gap-6 xl:gap-7">
        {/* Row 1 */}
        <MainMenuTile
          className="lg:col-span-2"
          onClick={() => handleNavigation('setup')}
          icon={<GameIcon />}
          tag={t('menu.play.tag')}
          shortcut={isDesktop ? '1' : undefined}
          title={t('menu.play.title')}
          shortLabel={t('menu.play.shortLabel')}
        />
        <MainMenuTile
          className="lg:col-span-2"
          onClick={() => handleNavigation('tournament')}
          icon={<TrophyIcon />}
          tag={t('menu.tournament.tag')}
          shortcut={isDesktop ? '2' : undefined}
          title={t('menu.tournament.title')}
          shortLabel={t('menu.tournament.shortLabel')}
        />
        <MainMenuTile
          className="lg:col-span-2"
          onClick={() => handleNavigation('training')}
          icon={<TargetIcon />}
          tag={t('menu.training.tag')}
          shortcut={isDesktop ? '3' : undefined}
          title={t('menu.training.title')}
          shortLabel={t('menu.training.shortLabel')}
        />

        {/* Row 2 — brick/pyramid offset centered under the gaps of Row 1 */}
        <MainMenuTile
          className="lg:col-start-2 lg:col-span-2"
          onClick={() => handleNavigation('profiles')}
          icon={<ProfileIcon />}
          tag={t('menu.profiles.tag')}
          shortcut={isDesktop ? '4' : undefined}
          title={t('menu.profiles.title')}
          shortLabel={t('menu.profiles.shortLabel')}
        />
        <MainMenuTile
          className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)] sm:mx-auto lg:max-w-none lg:mx-0 lg:col-start-4 lg:col-span-2"
          onClick={() => handleNavigation('settings')}
          icon={<SettingsIcon />}
          tag={t('menu.settings.tag')}
          shortcut={isDesktop ? '5' : undefined}
          title={t('menu.settings.title')}
          shortLabel={t('menu.settings.shortLabel')}
        />
      </div>
    </div>
  );
};

export default MainMenu;
