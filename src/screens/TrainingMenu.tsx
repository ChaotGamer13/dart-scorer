import React, { useEffect } from 'react';
import { useSettings } from '../hooks/useSettings';
import { useIsDesktop } from '../hooks/usePlatform';
import { useI18n } from '../hooks/useI18n';
import {
  TrainingMenuTarget,
  resolveTrainingMenuShortcut,
} from '../lib/menuNavigation';
import { BotIcon, TargetIcon } from '../components/MenuIcons';
import ScreenHeader from '../components/ui/ScreenHeader';

interface TrainingMenuProps {
  onNavigate: (screen: TrainingMenuTarget) => void;
  onBack: () => void;
}

const TrainingTile: React.FC<{
  onClick: () => void;
  title: string;
  subtitle: string;
  tag: string;
  shortcut?: string;
  icon: React.ReactNode;
  className?: string;
}> = ({ onClick, title, subtitle, tag, shortcut, icon, className = '' }) => (
  <button
    type="button"
    onClick={onClick}
    className={`w-full min-h-[156px] lg:min-h-[196px] xl:min-h-[224px] 2xl:min-h-[252px] p-6 lg:p-7 xl:p-8 terminal-panel hover:border-accent hover:bg-surface active:scale-[0.985] rounded-2xl text-left flex flex-col justify-between gap-5 transition-all duration-150 group focus:outline-none focus:border-accent focus:ring-2 focus:ring-accent/40 cursor-pointer ${className}`}
  >
    <div className="flex items-start justify-between w-full gap-3">
      <div className="w-11 h-11 lg:w-13 lg:h-13 xl:w-14 xl:h-14 text-accent transition-transform duration-150 group-hover:scale-110 shrink-0">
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
      <p className="text-xl lg:text-2xl xl:text-[26px] font-black tracking-tight text-ink group-hover:text-accent transition-colors leading-tight">
        {title}
      </p>
      <p className="text-xs sm:text-sm text-ink-muted mt-1.5 leading-snug line-clamp-2">
        {subtitle}
      </p>
    </div>
  </button>
);

const TrainingMenu: React.FC<TrainingMenuProps> = ({ onNavigate, onBack }) => {
  const { playSound } = useSettings();
  const isDesktop = useIsDesktop();
  const { t } = useI18n();

  const handleNavigation = (screen: TrainingMenuTarget) => {
    playSound('click', 'ui');
    onNavigate(screen);
  };

  // Desktop keyboard-first navigation: 1-5 open training modes
  useEffect(() => {
    if (!isDesktop) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const target = resolveTrainingMenuShortcut(e.key);
      if (target) {
        e.preventDefault();
        playSound('click', 'ui');
        onNavigate(target);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isDesktop, onNavigate, playSound]);

  return (
    <div className="flex-1 flex flex-col w-full max-w-[1440px] mx-auto gap-6 lg:gap-8 animate-panel-enter py-1 lg:py-2">
      <ScreenHeader
        backLabel={t('common.menu')}
        onBack={() => {
          playSound('click', 'ui');
          onBack();
        }}
        title={t('training.title')}
      />

      <div className="flex-1 flex flex-col justify-center gap-6 lg:gap-8 min-h-0">
        <div>
          <p className="text-[11px] lg:text-xs font-bold uppercase tracking-widest text-accent">
            {t('training.eyebrow')}
          </p>
          <p className="text-sm lg:text-base text-ink-muted mt-1">{t('training.subtitle')}</p>
        </div>

        {/* 5 training modes in matching 3 + 2 brick/pyramid layout */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 lg:gap-6 xl:gap-7">
          {/* Row 1 */}
          <TrainingTile
            className="lg:col-span-2"
            onClick={() => handleNavigation('bot-setup')}
            icon={<BotIcon />}
            tag={t('menu.bot.tag')}
            shortcut={isDesktop ? '1' : undefined}
            title={t('menu.bot.title')}
            subtitle={t('menu.bot.subtitle')}
          />
          <TrainingTile
            className="lg:col-span-2"
            onClick={() => handleNavigation('checkout-trainer')}
            icon={<TargetIcon />}
            tag={t('menu.trainer.tag')}
            shortcut={isDesktop ? '2' : undefined}
            title={t('menu.trainer.title')}
            subtitle={t('menu.trainer.subtitle')}
          />
          <TrainingTile
            className="lg:col-span-2"
            onClick={() => handleNavigation('bobs27')}
            icon={<TargetIcon />}
            tag={t('menu.bobs27.tag')}
            shortcut={isDesktop ? '3' : undefined}
            title={t('menu.bobs27.title')}
            subtitle={t('menu.bobs27.subtitle')}
          />

          {/* Row 2 — brick/pyramid offset centered under the gaps of Row 1 */}
          <TrainingTile
            className="lg:col-start-2 lg:col-span-2"
            onClick={() => handleNavigation('jdc')}
            icon={<TargetIcon />}
            tag={t('menu.jdc.tag')}
            shortcut={isDesktop ? '4' : undefined}
            title={t('menu.jdc.title')}
            subtitle={t('menu.jdc.subtitle')}
          />
          <TrainingTile
            className="sm:col-span-2 sm:max-w-[calc(50%-0.5rem)] sm:mx-auto lg:max-w-none lg:mx-0 lg:col-start-4 lg:col-span-2"
            onClick={() => handleNavigation('custom-segment')}
            icon={<TargetIcon />}
            tag={t('menu.customSegment.tag')}
            shortcut={isDesktop ? '5' : undefined}
            title={t('menu.customSegment.title')}
            subtitle={t('menu.customSegment.subtitle')}
          />
        </div>
      </div>
    </div>
  );
};

export default TrainingMenu;
