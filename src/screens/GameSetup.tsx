import React, { useState } from 'react';
import {
  AroundTheClockVariant,
  CricketVariant,
  GameConfig,
  InMode,
  OutMode,
  ShanghaiRange,
  SpielerProfil,
} from '../types';
import {
  AROUND_THE_CLOCK_MODE,
  CRICKET_MODE,
  DEFAULT_X01_MODE,
  GameMode,
  HALVE_IT_MODE,
  KILLER_MODE,
  LEG_OPTIONS,
  SET_LEG_OPTIONS,
  SET_OPTIONS,
  SHANGHAI_MODE,
  X01_MAX_STARTING_SCORE,
  X01_MIN_STARTING_SCORE,
  X01_MODES,
} from '../lib/constants';
import { isValidX01StartingScore } from '../lib/x01Engine';
import { assignRandomKillerNumbers, hasUniqueKillerNumbers } from '../lib/killerEngine';
import { createBotProfile } from '../lib/botEngine';
import { getPlayerDisplayColor } from '../lib/playerProfileMeta';
import PlayerAvatar from '../components/ui/PlayerAvatar';
import {
  CRICKET_BOT_MAX_MPR,
  CRICKET_BOT_MIN_MPR,
  CRICKET_BOT_MPR_STEP,
  createCricketBotProfile,
} from '../lib/cricketBotEngine';
import { movePlayerOrder, shufflePlayers } from '../lib/playerOrder';
import ScreenHeader from '../components/ui/ScreenHeader';
import ToggleSwitch from '../components/ui/ToggleSwitch';
import { useI18n } from '../hooks/useI18n';

interface GameSetupProps {
  allPlayers: SpielerProfil[];
  initialBotEnabled?: boolean;
  onStartGame: (selectedPlayers: SpielerProfil[], config: GameConfig) => void;
  onBack: () => void;
}

const GameSetup: React.FC<GameSetupProps> = ({
  allPlayers,
  initialBotEnabled = false,
  onStartGame,
  onBack,
}) => {
  const { t } = useI18n();
  const [selectedPlayers, setSelectedPlayers] = useState<SpielerProfil[]>(() =>
    allPlayers.length > 0 ? [allPlayers[0]] : []
  );
  const [gameMode, setGameMode] = useState<GameMode>(DEFAULT_X01_MODE);
  const [formatType, setFormatType] = useState<'legs' | 'sets'>('legs');
  const [legsToWin, setLegsToWin] = useState<number>(1);
  const [setsToWin, setSetsToWin] = useState<number>(2);
  const [legsPerSet, setLegsPerSet] = useState<number>(2);
  const [outMode, setOutMode] = useState<OutMode>('double');
  const [inMode, setInMode] = useState<InMode>('straight');
  const [cricketVariant, setCricketVariant] = useState<CricketVariant>('standard');
  const [atcVariant, setAtcVariant] = useState<AroundTheClockVariant>('all');
  const [atcFastTrack, setAtcFastTrack] = useState<boolean>(false);
  const [shanghaiRange, setShanghaiRange] = useState<ShanghaiRange>('classic');
  const [killerMaxLives, setKillerMaxLives] = useState<3 | 5>(3);
  const [killerNumbers, setKillerNumbers] = useState<Record<number, number>>({});
  const [botEnabled, setBotEnabled] = useState<boolean>(initialBotEnabled);
  const [botAverage, setBotAverage] = useState<number>(50);
  const [botTargetMpr, setBotTargetMpr] = useState<number>(2.5);
  const [handicapEnabled, setHandicapEnabled] = useState<boolean>(false);
  const [handicapInputs, setHandicapInputs] = useState<Record<number, string>>({});

  const isX01 = typeof gameMode === 'number';
  const isAtc = gameMode === AROUND_THE_CLOCK_MODE;
  const isShanghai = gameMode === SHANGHAI_MODE;
  const isKiller = gameMode === KILLER_MODE;
  const isHalveIt = gameMode === HALVE_IT_MODE;
  const isCricket = gameMode === CRICKET_MODE;
  const maxHumanPlayers = isKiller ? 6 : (isX01 || isCricket) && botEnabled ? 3 : 4;

  const currentKillerNums = selectedPlayers.map(
    (p, idx) => killerNumbers[p.id] ?? ((idx % 20) + 1)
  );
  const killerNumbersValid =
    !isKiller || (selectedPlayers.length >= 3 && hasUniqueKillerNumbers(currentKillerNums));

  const handleDrawKillerNumbers = () => {
    const drawn = assignRandomKillerNumbers(selectedPlayers.length);
    const next: Record<number, number> = {};
    selectedPlayers.forEach((p, idx) => {
      next[p.id] = drawn[idx];
    });
    setKillerNumbers(next);
  };

  const handleModeChange = (mode: GameMode) => {
    setGameMode(mode);
    if ((typeof mode === 'number' || mode === CRICKET_MODE) && botEnabled) {
      setSelectedPlayers((prev) => prev.slice(0, 3));
    }
  };

  const handleBotToggle = (enabled: boolean) => {
    setBotEnabled(enabled);
    if (enabled && (isX01 || isCricket)) {
      setSelectedPlayers((prev) => prev.slice(0, 3));
    }
  };

  const handleSelectPlayer = (player: SpielerProfil) => {
    if (
      selectedPlayers.length < maxHumanPlayers &&
      !selectedPlayers.some((p) => p.id === player.id)
    ) {
      setSelectedPlayers((prev) => [...prev, player]);
    }
  };

  const handleDeselectPlayer = (playerId: number) => {
    setSelectedPlayers((prev) => prev.filter((p) => p.id !== playerId));
  };

  const handleMovePlayer = (index: number, direction: 'up' | 'down') => {
    setSelectedPlayers((prev) => movePlayerOrder(prev, index, direction));
  };

  const handleShufflePlayers = () => {
    setSelectedPlayers((prev) => shufflePlayers(prev));
  };

  const availablePlayers = allPlayers.filter(
    (p) => !selectedPlayers.some((sp) => sp.id === p.id)
  );

  const baseX01Score = isX01 ? gameMode : DEFAULT_X01_MODE;
  const botId = -1000 - Math.max(20, Math.min(120, Math.round(botAverage)));
  const x01HandicapParticipants: Array<{ id: number; name: string; isBot?: boolean }> = isX01
    ? [
        ...selectedPlayers.slice(0, botEnabled ? 3 : 4).map((p) => ({ id: p.id, name: p.name })),
        ...(botEnabled ? [{ id: botId, name: `Bot (Ø ${botAverage})`, isBot: true }] : []),
      ]
    : [];

  const parseHandicapValue = (raw: string | undefined, fallback: number): number | null => {
    if (raw === undefined) return fallback;
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const num = Number(trimmed);
    return isValidX01StartingScore(num) ? num : null;
  };

  const getPlayerHandicapDisplay = (playerId: number): string =>
    handicapInputs[playerId] ?? String(baseX01Score);

  const getPlayerHandicapValue = (playerId: number): number | null =>
    parseHandicapValue(handicapInputs[playerId], baseX01Score);

  const handleAdjustHandicap = (playerId: number, delta: number) => {
    const current = getPlayerHandicapValue(playerId) ?? baseX01Score;
    const next = Math.max(
      X01_MIN_STARTING_SCORE,
      Math.min(X01_MAX_STARTING_SCORE, current + delta)
    );
    setHandicapInputs((prev) => ({ ...prev, [playerId]: String(next) }));
  };

  const handleResetHandicap = () => {
    setHandicapInputs({});
  };

  const invalidHandicapIds =
    isX01 && handicapEnabled
      ? x01HandicapParticipants
          .filter((p) => getPlayerHandicapValue(p.id) === null)
          .map((p) => p.id)
      : [];
  const hasInvalidHandicap = invalidHandicapIds.length > 0;
  const hasAnyHandicapOverride =
    isX01 &&
    handicapEnabled &&
    !hasInvalidHandicap &&
    x01HandicapParticipants.some((p) => (getPlayerHandicapValue(p.id) ?? baseX01Score) !== baseX01Score);

  const handleStart = () => {
    if (selectedPlayers.length === 0) return;

    if (isX01) {
      if (hasInvalidHandicap) return;
      const participants = botEnabled
        ? [...selectedPlayers.slice(0, 3), createBotProfile(botAverage)]
        : selectedPlayers;
      let playerStartingScores: Record<number, number> | undefined;
      if (hasAnyHandicapOverride) {
        playerStartingScores = {};
        for (const p of participants) {
          playerStartingScores[p.id] = getPlayerHandicapValue(p.id) ?? gameMode;
        }
      }
      onStartGame(participants, {
        mode: gameMode,
        legsToWin: formatType === 'sets' ? legsPerSet : legsToWin,
        ...(formatType === 'sets' ? { setsToWin } : {}),
        outMode,
        inMode,
        ...(playerStartingScores ? { playerStartingScores } : {}),
      });
    } else if (isAtc) {
      onStartGame(selectedPlayers, {
        mode: AROUND_THE_CLOCK_MODE,
        variant: atcVariant,
        fastTrack: atcVariant === 'all' ? atcFastTrack : false,
      });
    } else if (isShanghai) {
      if (selectedPlayers.length < 2) return;
      onStartGame(selectedPlayers, {
        mode: SHANGHAI_MODE,
        range: shanghaiRange,
      });
    } else if (isKiller) {
      if (selectedPlayers.length < 3 || !hasUniqueKillerNumbers(currentKillerNums)) return;
      onStartGame(selectedPlayers, {
        mode: KILLER_MODE,
        maxLives: killerMaxLives,
        playerNumbers: currentKillerNums,
      });
    } else if (isHalveIt) {
      if (selectedPlayers.length < 2) return;
      onStartGame(selectedPlayers, {
        mode: HALVE_IT_MODE,
      });
    } else {
      const participants = botEnabled
        ? [...selectedPlayers.slice(0, 3), createCricketBotProfile(botTargetMpr)]
        : selectedPlayers;
      onStartGame(participants, {
        mode: CRICKET_MODE,
        variant: cricketVariant,
      });
    }
  };

  const legLabel = (legsToWinVal: number): string => {
    if (legsToWinVal === 1) return t('setup.singleLeg');
    if (legsToWinVal === 2) return t('setup.bestOf3');
    if (legsToWinVal === 3) return t('setup.bestOf5');
    if (legsToWinVal === 4) return t('setup.bestOf7');
    return `Best of ${legsToWinVal * 2 - 1}`;
  };

  const segBtn = (active: boolean) =>
    `min-h-[42px] px-2.5 rounded border text-xs sm:text-sm font-bold transition-colors ${
      active
        ? 'bg-accent border-accent text-sisal'
        : 'bg-surface hover:bg-surface-hover border-line text-ink'
    }`;

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1 lg:py-2">
      <div className="terminal-panel rounded-xl p-4 sm:p-6 lg:p-7 lg:min-h-[540px] max-w-7xl mx-auto flex flex-col w-full gap-5 lg:gap-6">
        <ScreenHeader backLabel={t('common.menu')} onBack={onBack} title={t('setup.title')} />

        {/* 2-column widescreen desktop layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left column: Mode, format, rules & bot */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Mode Selector */}
          <div className="terminal-surface rounded-lg p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2.5">
              {t('setup.gameMode')}
            </p>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
              {X01_MODES.map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => handleModeChange(mode)}
                  className={`${segBtn(gameMode === mode)} tabular-nums`}
                >
                  {mode}
                </button>
              ))}
              <button
                type="button"
                onClick={() => handleModeChange(CRICKET_MODE)}
                className={segBtn(gameMode === CRICKET_MODE)}
              >
                Cricket
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(AROUND_THE_CLOCK_MODE)}
                className={segBtn(gameMode === AROUND_THE_CLOCK_MODE)}
                title={t('atc.title')}
              >
                ATC
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(SHANGHAI_MODE)}
                className={segBtn(gameMode === SHANGHAI_MODE)}
                title={t('shanghai.title')}
              >
                SHG
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(KILLER_MODE)}
                className={segBtn(gameMode === KILLER_MODE)}
                title={t('killer.title')}
              >
                KLR
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(HALVE_IT_MODE)}
                className={segBtn(gameMode === HALVE_IT_MODE)}
                title={t('halveit.title')}
              >
                HLV
              </button>
            </div>
          </div>

          {isX01 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="terminal-surface rounded-lg p-4 flex flex-col gap-2.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('setup.matchFormat')}
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFormatType('legs')}
                    className={segBtn(formatType === 'legs')}
                  >
                    {t('setup.formatLegsOnly')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormatType('sets')}
                    className={segBtn(formatType === 'sets')}
                  >
                    {t('setup.formatSetsAndLegs')}
                  </button>
                </div>

                {formatType === 'legs' ? (
                  <div className="grid grid-cols-2 gap-1.5">
                    {LEG_OPTIONS.map((opt) => (
                      <button
                        key={opt.legsToWin}
                        type="button"
                        onClick={() => setLegsToWin(opt.legsToWin)}
                        className={segBtn(legsToWin === opt.legsToWin)}
                      >
                        {legLabel(opt.legsToWin)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                        {t('setup.setsToWin')}
                      </p>
                      <div className="grid grid-cols-4 gap-1.5">
                        {SET_OPTIONS.map((count) => (
                          <button
                            key={count}
                            type="button"
                            onClick={() => setSetsToWin(count)}
                            className={`${segBtn(setsToWin === count)} tabular-nums`}
                            title={t('setup.firstToSets', { count })}
                          >
                            {count}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1">
                        {t('setup.legsPerSet')}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SET_LEG_OPTIONS.map((opt) => (
                          <button
                            key={opt.legsToWin}
                            type="button"
                            onClick={() => setLegsPerSet(opt.legsToWin)}
                            className={segBtn(legsPerSet === opt.legsToWin)}
                          >
                            {legLabel(opt.legsToWin)}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="terminal-surface rounded-lg p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2.5">
                  {t('setup.outInRule')}
                </p>
                <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                  {(
                    [
                      { id: 'double', label: 'Double' },
                      { id: 'straight', label: 'Straight' },
                      { id: 'master', label: 'Master' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOutMode(opt.id)}
                      className={segBtn(outMode === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'straight', label: 'Straight-In' },
                      { id: 'double', label: 'Double-In' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setInMode(opt.id)}
                      className={segBtn(inMode === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 terminal-surface rounded-lg p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {t('setup.trainingBot')}
                  </span>
                  <ToggleSwitch
                    checked={botEnabled}
                    onChange={handleBotToggle}
                    ariaLabel={t('setup.trainingBot')}
                  />
                </div>
                {botEnabled ? (
                  <div>
                    <div className="flex justify-between text-xs text-ink-muted mb-1.5">
                      <span>{t('setup.targetAverage')}</span>
                      <span className="font-black tabular-nums text-accent">Ø {botAverage}</span>
                    </div>
                    <input
                      type="range"
                      min={25}
                      max={110}
                      step={5}
                      value={botAverage}
                      onChange={(e) => setBotAverage(parseInt(e.target.value, 10))}
                      className="w-full accent-accent cursor-pointer"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">{t('setup.botDesc')}</p>
                )}
              </div>

              <div className="sm:col-span-2 terminal-surface rounded-lg p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted truncate">
                      {t('setup.handicap')}
                    </span>
                    {hasAnyHandicapOverride && (
                      <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent shrink-0">
                        {t('setup.handicapActive')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {handicapEnabled && Object.keys(handicapInputs).length > 0 && (
                      <button
                        type="button"
                        onClick={handleResetHandicap}
                        className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-line bg-panel hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors"
                      >
                        {t('setup.handicapReset', { score: baseX01Score })}
                      </button>
                    )}
                    <ToggleSwitch
                      checked={handicapEnabled}
                      onChange={setHandicapEnabled}
                      ariaLabel={t('setup.handicap')}
                    />
                  </div>
                </div>
                {handicapEnabled ? (
                  <div className="flex flex-col gap-2">
                    {x01HandicapParticipants.map((p) => {
                      const raw = getPlayerHandicapDisplay(p.id);
                      const parsed = getPlayerHandicapValue(p.id);
                      const isInvalid = parsed === null;
                      const isModified = parsed !== null && parsed !== baseX01Score;
                      return (
                        <div
                          key={p.id}
                          className={`flex flex-wrap items-center justify-between gap-2 bg-panel border rounded-md px-3 py-2 ${
                            isInvalid
                              ? 'border-board-red'
                              : isModified
                                ? 'border-accent'
                                : 'border-line'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="text-xs font-bold text-ink truncate max-w-[140px]">
                              {p.name}
                            </span>
                            {isModified && (
                              <span className="text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent shrink-0">
                                {baseX01Score} → {parsed}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {([-100, -50] as const).map((delta) => (
                              <button
                                key={delta}
                                type="button"
                                onClick={() => handleAdjustHandicap(p.id, delta)}
                                className="h-7 px-2 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold tabular-nums text-ink transition-colors"
                              >
                                {delta}
                              </button>
                            ))}
                            <input
                              type="number"
                              inputMode="numeric"
                              min={X01_MIN_STARTING_SCORE}
                              max={X01_MAX_STARTING_SCORE}
                              step={1}
                              value={raw}
                              aria-label={`${p.name} ${t('setup.handicap')}`}
                              onChange={(e) => {
                                const val = e.target.value;
                                setHandicapInputs((prev) => ({ ...prev, [p.id]: val }));
                              }}
                              className={`w-16 h-7 bg-canvas border rounded px-1.5 text-xs font-black text-center tabular-nums text-ink ${
                                isInvalid ? 'border-board-red text-board-red' : 'border-line'
                              }`}
                            />
                            {([50, 100] as const).map((delta) => (
                              <button
                                key={delta}
                                type="button"
                                onClick={() => handleAdjustHandicap(p.id, delta)}
                                className="h-7 px-2 rounded border border-line bg-surface hover:bg-surface-hover text-[11px] font-bold tabular-nums text-ink transition-colors"
                              >
                                +{delta}
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                    {hasInvalidHandicap && (
                      <p className="text-xs font-semibold text-board-red">
                        {t('setup.handicapError')}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">{t('setup.handicapDesc')}</p>
                )}
              </div>
            </div>
          ) : isAtc ? (
            <div className="flex flex-col gap-4">
              <div className="terminal-surface rounded-lg p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2.5">
                  {t('atc.variant')}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'all', label: t('atc.variantAll') },
                      { id: 'singles', label: t('atc.variantSingles') },
                      { id: 'doubles', label: t('atc.variantDoubles') },
                      { id: 'triples', label: t('atc.variantTriples') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setAtcVariant(opt.id)}
                      className={segBtn(atcVariant === opt.id)}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {atcVariant === 'all' && (
                <div className="terminal-surface rounded-lg p-4 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-ink">
                      {t('atc.fastTrack')}
                    </p>
                    <p className="text-xs text-ink-muted mt-0.5">{t('atc.fastTrackDesc')}</p>
                  </div>
                  <ToggleSwitch
                    checked={atcFastTrack}
                    onChange={setAtcFastTrack}
                    ariaLabel={t('atc.fastTrack')}
                  />
                </div>
              )}
            </div>
          ) : isShanghai ? (
            <div className="terminal-surface rounded-lg p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2.5">
                {t('shanghai.range')}
              </p>
              <div className="grid grid-cols-2 gap-2 max-w-md">
                <button
                  type="button"
                  onClick={() => setShanghaiRange('classic')}
                  className={segBtn(shanghaiRange === 'classic')}
                >
                  {t('shanghai.rangeClassic')}
                </button>
                <button
                  type="button"
                  onClick={() => setShanghaiRange('high')}
                  className={segBtn(shanghaiRange === 'high')}
                >
                  {t('shanghai.rangeHigh')}
                </button>
              </div>
              {selectedPlayers.length < 2 && (
                <p className="text-xs font-semibold text-board-red mt-3">
                  {t('shanghai.minPlayers')}
                </p>
              )}
            </div>
          ) : isKiller ? (
            <div className="terminal-surface rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  {t('killer.maxLives')}
                </p>
                <div className="flex gap-1.5">
                  {([3, 5] as const).map((lives) => (
                    <button
                      key={lives}
                      type="button"
                      onClick={() => setKillerMaxLives(lives)}
                      className={`${segBtn(killerMaxLives === lives)} w-16 tabular-nums`}
                    >
                      {lives}
                    </button>
                  ))}
                </div>
              </div>

              {selectedPlayers.length > 0 && (
                <div className="border-t border-line pt-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      {t('killer.number')} (1–20)
                    </span>
                    <button
                      type="button"
                      onClick={handleDrawKillerNumbers}
                      className="text-xs font-bold uppercase tracking-wider px-3 py-1 rounded border border-accent bg-accent/15 text-accent hover:bg-accent/25 transition-colors"
                    >
                      {t('killer.drawNumbers')}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {selectedPlayers.map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 bg-panel border border-line rounded px-2.5 py-1.5"
                      >
                        <span className="text-xs font-bold text-ink truncate">{p.name}</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={killerNumbers[p.id] ?? (idx % 20) + 1}
                          onChange={(e) => {
                            const val = Math.max(
                              1,
                              Math.min(20, parseInt(e.target.value, 10) || 1)
                            );
                            setKillerNumbers((prev) => ({ ...prev, [p.id]: val }));
                          }}
                          className="w-16 bg-canvas border border-line rounded px-2 py-0.5 text-sm font-black text-center tabular-nums text-ink"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedPlayers.length < 3 && (
                <p className="text-xs font-semibold text-board-red">{t('killer.minPlayers')}</p>
              )}
              {selectedPlayers.length >= 3 && !hasUniqueKillerNumbers(currentKillerNums) && (
                <p className="text-xs font-semibold text-board-red">
                  {t('killer.duplicateNumbers')}
                </p>
              )}
            </div>
          ) : isHalveIt ? (
            <div className="terminal-surface rounded-lg p-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2">
                {t('halveit.title')}
              </p>
              <p className="text-xs text-ink-muted tabular-nums">
                40 Pts · 20 → 16 → D → 14 → T → 12 → BULL
              </p>
              {selectedPlayers.length < 2 && (
                <p className="text-xs font-semibold text-board-red mt-3">
                  {t('halveit.minPlayers')}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              <div className="terminal-surface rounded-lg p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted mb-2.5">
                  {t('setup.cricketVariant')}
                </p>
                <div className="grid grid-cols-2 gap-2 max-w-md">
                  <button
                    type="button"
                    onClick={() => setCricketVariant('standard')}
                    className={segBtn(cricketVariant === 'standard')}
                  >
                    {t('common.standard')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCricketVariant('cutthroat')}
                    className={segBtn(cricketVariant === 'cutthroat')}
                  >
                    {t('common.cutthroat')}
                  </button>
                </div>
              </div>

              <div className="terminal-surface rounded-lg p-4 flex flex-col justify-between gap-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                    {t('setup.trainingBot')}
                  </span>
                  <ToggleSwitch
                    checked={botEnabled}
                    onChange={handleBotToggle}
                    ariaLabel={t('setup.trainingBot')}
                  />
                </div>
                {botEnabled ? (
                  <div>
                    <div className="flex justify-between text-xs text-ink-muted mb-1.5">
                      <span>{t('setup.targetMpr')}</span>
                      <span className="font-black tabular-nums text-accent">
                        MPR {botTargetMpr.toFixed(1)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={CRICKET_BOT_MIN_MPR}
                      max={CRICKET_BOT_MAX_MPR}
                      step={CRICKET_BOT_MPR_STEP}
                      value={botTargetMpr}
                      onChange={(e) => setBotTargetMpr(parseFloat(e.target.value))}
                      className="w-full accent-accent cursor-pointer"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">{t('setup.cricketBotDesc')}</p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right column: Player selection, order & Start Match */}
        <div className="lg:col-span-5 terminal-surface rounded-lg p-4 flex flex-col gap-4">
          <div className="flex-1 flex flex-col gap-4 min-h-0">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted border-b border-line pb-1.5 mb-2">
                {t('setup.availablePlayers')}
              </p>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {availablePlayers.length > 0 ? (
                  availablePlayers.map((player) => (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => handleSelectPlayer(player)}
                      disabled={selectedPlayers.length >= maxHumanPlayers}
                      className="w-full min-h-[42px] text-left bg-panel hover:border-accent border border-line px-3 py-2 rounded-md transition-colors flex justify-between items-center disabled:opacity-35"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <PlayerAvatar
                          icon={player.avatarIcon}
                          color={getPlayerDisplayColor(player, player.id)}
                          size="xs"
                        />
                        <span className="flex flex-col min-w-0">
                          <span className="font-bold text-sm text-ink truncate">{player.name}</span>
                          {player.nickname && (
                            <span className="text-[11px] text-ink-muted italic truncate">
                              &ldquo;{player.nickname}&rdquo;
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="text-xs text-ink-muted tabular-nums">
                        Ø {player.statistiken.threeDartAverage.toFixed(1)}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="text-xs text-ink-muted py-2">{t('setup.noMorePlayers')}</p>
                )}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between border-b border-line pb-1.5 mb-2 gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted tabular-nums">
                  {t('setup.selectedPlayers', {
                    count: selectedPlayers.length + ((isX01 || isCricket) && botEnabled ? 1 : 0),
                  })}
                </p>
                {selectedPlayers.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleShufflePlayers}
                    className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-line bg-panel hover:bg-surface-hover text-ink-muted hover:text-ink transition-colors"
                    title={t('setup.shuffleTitle')}
                  >
                    {t('setup.shuffle')}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {selectedPlayers.map((player, idx) => (
                  <div
                    key={player.id}
                    className="w-full min-h-[42px] flex justify-between items-center gap-2 bg-panel border border-line px-3 py-2 rounded-md"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-bold text-ink-muted tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <PlayerAvatar
                        icon={player.avatarIcon}
                        color={getPlayerDisplayColor(player, idx)}
                        size="xs"
                      />
                      <span className="flex flex-col min-w-0">
                        <span className="font-bold text-sm text-ink truncate">{player.name}</span>
                        {isX01 &&
                          handicapEnabled &&
                          (() => {
                            const hcScore = getPlayerHandicapValue(player.id);
                            return hcScore !== null && hcScore !== baseX01Score ? (
                              <span className="text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded bg-accent/15 border border-accent/60 text-accent w-fit mt-0.5">
                                {t('game.startScore', { score: hcScore })}
                              </span>
                            ) : null;
                          })()}
                        {player.nickname && (
                          <span className="text-[11px] text-ink-muted italic truncate">
                            &ldquo;{player.nickname}&rdquo;
                          </span>
                        )}
                      </span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      {selectedPlayers.length >= 2 && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleMovePlayer(idx, 'up')}
                            disabled={idx === 0}
                            aria-label={`${player.name} ${t('setup.moveUp')}`}
                            title={t('setup.moveUp')}
                            className="h-7 w-7 rounded border border-line bg-surface hover:bg-surface-hover text-ink text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                          >
                            ▲
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMovePlayer(idx, 'down')}
                            disabled={idx === selectedPlayers.length - 1}
                            aria-label={`${player.name} ${t('setup.moveDown')}`}
                            title={t('setup.moveDown')}
                            className="h-7 w-7 rounded border border-line bg-surface hover:bg-surface-hover text-ink text-xs font-bold disabled:opacity-25 disabled:cursor-not-allowed transition-colors"
                          >
                            ▼
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => handleDeselectPlayer(player.id)}
                        className="ml-1 text-xs font-bold uppercase text-board-red hover:underline"
                      >
                        {t('common.remove')}
                      </button>
                    </div>
                  </div>
                ))}
                {(isX01 || isCricket) && botEnabled && (
                  <div className="w-full min-h-[42px] flex justify-between items-center bg-accent/15 border border-accent px-3 py-2 rounded-md">
                    <span className="font-bold text-sm text-ink tabular-nums">
                      {isCricket
                        ? `Bot (MPR ${botTargetMpr.toFixed(1)})`
                        : `Bot (Ø ${botAverage})`}
                    </span>
                    <span className="text-[11px] font-bold uppercase text-accent">AI</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleStart}
            disabled={
              selectedPlayers.length === 0 ||
              (isShanghai && selectedPlayers.length < 2) ||
              (isHalveIt && selectedPlayers.length < 2) ||
              !killerNumbersValid ||
              hasInvalidHandicap
            }
            className="w-full min-h-[54px] px-8 bg-board-green hover:bg-board-green-hover text-sisal font-black uppercase tracking-wider text-sm rounded-lg transition-colors disabled:opacity-35 disabled:cursor-not-allowed"
          >
            {t('setup.startMatch')}
          </button>
        </div>
      </div>
      </div>
    </div>
  );
};

export default GameSetup;
