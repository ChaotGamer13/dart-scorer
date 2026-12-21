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
  // 2v2 Team mode state (X01 & Cricket)
  const [teamMode, setTeamMode] = useState<boolean>(false);
  const [teamNames, setTeamNames] = useState<[string, string]>(['Team A', 'Team B']);
  type TeamSlotConfig =
    | { kind: 'human'; playerId: number | null }
    | { kind: 'bot'; targetAvg: number; targetMpr: number };
  const [teamSlots, setTeamSlots] = useState<[TeamSlotConfig, TeamSlotConfig, TeamSlotConfig, TeamSlotConfig]>(() => [
    { kind: 'human', playerId: allPlayers[0]?.id ?? null },
    { kind: 'human', playerId: allPlayers[1]?.id ?? null },
    { kind: 'human', playerId: allPlayers[2]?.id ?? null },
    { kind: 'human', playerId: allPlayers[3]?.id ?? null },
  ]);
  const [teamHandicapInputs, setTeamHandicapInputs] = useState<[string, string]>(['', '']);

  const isX01 = typeof gameMode === 'number';
  const isAtc = gameMode === AROUND_THE_CLOCK_MODE;
  const isShanghai = gameMode === SHANGHAI_MODE;
  const isKiller = gameMode === KILLER_MODE;
  const isHalveIt = gameMode === HALVE_IT_MODE;
  const isCricket = gameMode === CRICKET_MODE;
  const supportsTeamMode = isX01 || isCricket;
  const isTeamModeActive = supportsTeamMode && teamMode;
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
  // Validation for 2v2 Team slots: [A1, A2, B1, B2]
  const teamHumanIds = teamSlots
    .filter((s): s is { kind: 'human'; playerId: number | null } => s.kind === 'human')
    .map((s) => s.playerId);
  const teamSlotsIncomplete =
    isTeamModeActive && teamHumanIds.some((id) => id === null || !allPlayers.some((p) => p.id === id));
  const nonNullTeamHumanIds = teamHumanIds.filter((id): id is number => id !== null);
  const teamHasDuplicateHuman =
    isTeamModeActive && new Set(nonNullTeamHumanIds).size !== nonNullTeamHumanIds.length;

  const getTeamHandicapDisplay = (teamIdx: 0 | 1): string =>
    teamHandicapInputs[teamIdx] || String(baseX01Score);

  const getTeamHandicapValue = (teamIdx: 0 | 1): number | null => {
    const raw = teamHandicapInputs[teamIdx];
    if (!raw) return baseX01Score;
    return parseHandicapValue(raw, baseX01Score);
  };

  const handleAdjustTeamHandicap = (teamIdx: 0 | 1, delta: number) => {
    const current = getTeamHandicapValue(teamIdx) ?? baseX01Score;
    const next = Math.max(X01_MIN_STARTING_SCORE, Math.min(X01_MAX_STARTING_SCORE, current + delta));
    setTeamHandicapInputs((prev) =>
      teamIdx === 0 ? [String(next), prev[1]] : [prev[0], String(next)]
    );
  };

  const hasInvalidTeamHandicap =
    isX01 &&
    isTeamModeActive &&
    handicapEnabled &&
    (getTeamHandicapValue(0) === null || getTeamHandicapValue(1) === null);

  const hasInvalidHandicap = isTeamModeActive
    ? hasInvalidTeamHandicap
    : invalidHandicapIds.length > 0;

  const hasAnyHandicapOverride =
    isX01 &&
    !isTeamModeActive &&
    handicapEnabled &&
    !hasInvalidHandicap &&
    x01HandicapParticipants.some(
      (p) => (getPlayerHandicapValue(p.id) ?? baseX01Score) !== baseX01Score
    );

  const buildTeamParticipant = (slotIdx: 0 | 1 | 2 | 3): SpielerProfil | null => {
    const slot = teamSlots[slotIdx];
    if (slot.kind === 'human') {
      return allPlayers.find((p) => p.id === slot.playerId) ?? null;
    }
    const base = isCricket
      ? createCricketBotProfile(slot.targetMpr)
      : createBotProfile(slot.targetAvg);
    // Guarantee unique negative IDs when multiple bots share the same target strength
    return {
      ...base,
      id: -3000 - slotIdx * 100 - Math.abs(base.id % 100),
      name: isCricket
        ? `Bot ${slotIdx + 1} (MPR ${slot.targetMpr.toFixed(1)})`
        : `Bot ${slotIdx + 1} (Ø ${slot.targetAvg})`,
    };
  };

  const handleStart = () => {
    if (isTeamModeActive) {
      if (teamSlotsIncomplete || teamHasDuplicateHuman || hasInvalidTeamHandicap) return;
      const a1 = buildTeamParticipant(0);
      const a2 = buildTeamParticipant(1);
      const b1 = buildTeamParticipant(2);
      const b2 = buildTeamParticipant(3);
      if (!a1 || !a2 || !b1 || !b2) return;
      // STRICT PDC rotation order: [A1, B1, A2, B2]
      const orderedParticipants: SpielerProfil[] = [a1, b1, a2, b2];
      const safeNames: [string, string] = [
        teamNames[0].trim().slice(0, 30) || 'Team A',
        teamNames[1].trim().slice(0, 30) || 'Team B',
      ];
      if (isX01) {
        let playerStartingScores: Record<number, number> | undefined;
        if (handicapEnabled) {
          const scoreA = getTeamHandicapValue(0) ?? gameMode;
          const scoreB = getTeamHandicapValue(1) ?? gameMode;
          if (scoreA !== gameMode || scoreB !== gameMode) {
            playerStartingScores = {
              [a1.id]: scoreA,
              [a2.id]: scoreA,
              [b1.id]: scoreB,
              [b2.id]: scoreB,
            };
          }
        }
        onStartGame(orderedParticipants, {
          mode: gameMode,
          legsToWin: formatType === 'sets' ? legsPerSet : legsToWin,
          ...(formatType === 'sets' ? { setsToWin } : {}),
          outMode,
          inMode,
          teamMode: true,
          teamNames: safeNames,
          ...(playerStartingScores ? { playerStartingScores } : {}),
        });
      } else {
        onStartGame(orderedParticipants, {
          mode: CRICKET_MODE,
          variant: cricketVariant,
          teamMode: true,
          teamNames: safeNames,
        });
      }
      return;
    }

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
    `setup-option-btn px-2.5 rounded-md border font-bold transition-all cursor-pointer ${
      active
        ? 'setup-option-btn-active'
        : 'bg-panel hover:bg-surface-hover border-line-strong/70 text-ink'
    }`;

  return (
    <div className="flex-1 flex flex-col lg:justify-center w-full py-1">
      <div className="setup-shell terminal-panel rounded-2xl p-4 sm:p-5 lg:p-6 xl:p-7 flex flex-col gap-4 lg:gap-5">
        <ScreenHeader backLabel={t('common.menu')} onBack={onBack} title={t('setup.title')} />

        {/* 2-column widescreen desktop layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 xl:gap-6 items-stretch">
        {/* Left column: Mode, format, rules & bot */}
        <div className="lg:col-span-7 flex flex-col gap-3.5 xl:gap-4">
          {/* Mode Selector */}
          <div className="setup-card rounded-xl p-4 xl:p-5 flex flex-col gap-2">
            <p className="setup-section-label">
              {t('setup.gameMode')}
            </p>
            <div className="grid grid-cols-5 gap-2">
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
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
              <button
                type="button"
                onClick={() => handleModeChange(CRICKET_MODE)}
                className={`${segBtn(gameMode === CRICKET_MODE)} whitespace-nowrap`}
              >
                Cricket
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(AROUND_THE_CLOCK_MODE)}
                className={`${segBtn(gameMode === AROUND_THE_CLOCK_MODE)} whitespace-nowrap px-2`}
                title={t('atc.title')}
              >
                {t('atc.title')}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(SHANGHAI_MODE)}
                className={`${segBtn(gameMode === SHANGHAI_MODE)} whitespace-nowrap`}
                title={t('shanghai.title')}
              >
                {t('shanghai.title')}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(KILLER_MODE)}
                className={`${segBtn(gameMode === KILLER_MODE)} whitespace-nowrap`}
                title={t('killer.title')}
              >
                {t('killer.title')}
              </button>
              <button
                type="button"
                onClick={() => handleModeChange(HALVE_IT_MODE)}
                className={`${segBtn(gameMode === HALVE_IT_MODE)} whitespace-nowrap`}
                title={t('halveit.title')}
              >
                {t('halveit.title')}
              </button>
            </div>
          </div>

          {supportsTeamMode && (
            <div className="setup-card rounded-xl p-3 xl:p-3.5 flex items-center justify-between gap-3">
              <div className="grid grid-cols-2 gap-1.5 flex-1 max-w-sm">
                <button
                  type="button"
                  onClick={() => setTeamMode(false)}
                  className={segBtn(!teamMode)}
                >
                  {t('setup.modeSingles')}
                </button>
                <button
                  type="button"
                  onClick={() => setTeamMode(true)}
                  className={segBtn(teamMode)}
                >
                  {t('setup.modeTeams2v2')}
                </button>
              </div>
              {isTeamModeActive && (
                <span className="text-[11px] font-bold uppercase tracking-wider text-accent shrink-0 hidden sm:inline">
                  A1 → B1 → A2 → B2
                </span>
              )}
            </div>
          )}

          {isX01 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="setup-card rounded-xl p-4 xl:p-5 flex flex-col gap-2.5">
                <p className="setup-section-label">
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

              <div className="setup-card rounded-xl p-4 xl:p-5 flex flex-col gap-2.5">
                <p className="setup-section-label">
                  {t('setup.outInRule')}
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'double', label: t('setup.outDouble') },
                      { id: 'straight', label: t('setup.outStraight') },
                      { id: 'master', label: t('setup.outMaster') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setOutMode(opt.id)}
                      className={`${segBtn(outMode === opt.id)} whitespace-nowrap px-2`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'straight', label: t('setup.inStraight') },
                      { id: 'double', label: t('setup.inDouble') },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setInMode(opt.id)}
                      className={`${segBtn(inMode === opt.id)} whitespace-nowrap`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="sm:col-span-2 setup-card rounded-xl p-4 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between">
                  <span className="setup-section-label">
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

              <div className="sm:col-span-2 setup-card rounded-xl p-4 flex flex-col gap-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="setup-section-label truncate">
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
          {isTeamModeActive ? (
            <div className="flex-1 flex flex-col gap-3 min-h-0 overflow-y-auto pr-1">
              {([0, 1] as const).map((teamIdx) => {
                const slotIndices = (teamIdx === 0 ? [0, 1] : [2, 3]) as [0 | 2, 1 | 3];
                const slotLabels = teamIdx === 0 ? ['A1', 'A2'] : ['B1', 'B2'];
                const teamLabel = teamIdx === 0 ? t('setup.teamA') : t('setup.teamB');
                return (
                  <div
                    key={teamIdx}
                    className="bg-panel border border-line rounded-lg p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-accent/15 border border-accent text-accent shrink-0">
                        {teamLabel}
                      </span>
                      <input
                        type="text"
                        maxLength={30}
                        value={teamNames[teamIdx]}
                        aria-label={`${teamLabel} ${t('setup.teamName')}`}
                        onChange={(e) => {
                          const val = e.target.value;
                          setTeamNames((prev) =>
                            teamIdx === 0 ? [val, prev[1]] : [prev[0], val]
                          );
                        }}
                        className="flex-1 min-w-0 bg-canvas border border-line rounded px-2.5 py-1 text-xs font-bold text-ink"
                      />
                    </div>

                    {isX01 && handicapEnabled && (
                      <div className="flex flex-wrap items-center justify-between gap-1.5 bg-surface/60 border border-line rounded px-2 py-1.5">
                        <span className="text-[10px] font-bold uppercase text-ink-muted">
                          {t('game.startScore', { score: getTeamHandicapValue(teamIdx) ?? baseX01Score })}
                        </span>
                        <div className="flex items-center gap-1">
                          {([-100, -50] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => handleAdjustTeamHandicap(teamIdx, d)}
                              className="h-6 px-1.5 rounded border border-line bg-panel text-[10px] font-bold tabular-nums text-ink"
                            >
                              {d}
                            </button>
                          ))}
                          <input
                            type="number"
                            inputMode="numeric"
                            min={X01_MIN_STARTING_SCORE}
                            max={X01_MAX_STARTING_SCORE}
                            step={1}
                            value={getTeamHandicapDisplay(teamIdx)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setTeamHandicapInputs((prev) =>
                                teamIdx === 0 ? [val, prev[1]] : [prev[0], val]
                              );
                            }}
                            className={`w-14 h-6 bg-canvas border rounded px-1 text-[11px] font-black text-center tabular-nums text-ink ${
                              getTeamHandicapValue(teamIdx) === null
                                ? 'border-board-red text-board-red'
                                : 'border-line'
                            }`}
                          />
                          {([50, 100] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              onClick={() => handleAdjustTeamHandicap(teamIdx, d)}
                              className="h-6 px-1.5 rounded border border-line bg-panel text-[10px] font-bold tabular-nums text-ink"
                            >
                              +{d}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {slotIndices.map((slotIdx, localIdx) => {
                      const slot = teamSlots[slotIdx];
                      const updateSlot = (next: TeamSlotConfig) => {
                        setTeamSlots((prev) => {
                          const copy = [...prev] as [TeamSlotConfig, TeamSlotConfig, TeamSlotConfig, TeamSlotConfig];
                          copy[slotIdx] = next;
                          return copy;
                        });
                      };
                      return (
                        <div key={slotIdx} className="flex flex-col gap-1.5 bg-surface/50 border border-line rounded-md p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black text-ink-muted w-6 shrink-0">
                              {slotLabels[localIdx]}
                            </span>
                            {slot.kind === 'human' ? (
                              <select
                                value={slot.playerId ?? ''}
                                onChange={(e) =>
                                  updateSlot({
                                    kind: 'human',
                                    playerId: e.target.value ? Number(e.target.value) : null,
                                  })
                                }
                                className="flex-1 min-w-0 bg-canvas border border-line rounded px-2 py-1 text-xs font-bold text-ink"
                              >
                                <option value="">{t('setup.slotSelectPlayer')}</option>
                                {allPlayers.map((pl) => (
                                  <option key={pl.id} value={pl.id}>
                                    {pl.name}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <div className="flex-1 flex items-center gap-2 min-w-0">
                                <span className="text-xs font-black text-accent shrink-0 tabular-nums">
                                  {isCricket
                                    ? `MPR ${slot.targetMpr.toFixed(1)}`
                                    : `Ø ${slot.targetAvg}`}
                                </span>
                                <input
                                  type="range"
                                  min={isCricket ? CRICKET_BOT_MIN_MPR : 25}
                                  max={isCricket ? CRICKET_BOT_MAX_MPR : 110}
                                  step={isCricket ? CRICKET_BOT_MPR_STEP : 5}
                                  value={isCricket ? slot.targetMpr : slot.targetAvg}
                                  onChange={(e) =>
                                    updateSlot(
                                      isCricket
                                        ? { ...slot, targetMpr: parseFloat(e.target.value) }
                                        : { ...slot, targetAvg: parseInt(e.target.value, 10) }
                                    )
                                  }
                                  className="flex-1 accent-accent cursor-pointer"
                                />
                              </div>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                updateSlot(
                                  slot.kind === 'bot'
                                    ? { kind: 'human', playerId: allPlayers[0]?.id ?? null }
                                    : { kind: 'bot', targetAvg: 50, targetMpr: 2.5 }
                                )
                              }
                              className={`text-[10px] font-black uppercase px-2 py-1 rounded border shrink-0 transition-colors ${
                                slot.kind === 'bot'
                                  ? 'bg-accent border-accent text-sisal'
                                  : 'bg-panel border-line text-ink-muted hover:text-ink'
                              }`}
                            >
                              {t('setup.slotBot')}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              {teamHasDuplicateHuman && (
                <p className="text-xs font-semibold text-board-red">
                  {t('setup.teamsDuplicatePlayer')}
                </p>
              )}
              {!teamHasDuplicateHuman && teamSlotsIncomplete && (
                <p className="text-xs font-semibold text-board-red">
                  {t('setup.teamsIncomplete')}
                </p>
              )}
              {hasInvalidTeamHandicap && (
                <p className="text-xs font-semibold text-board-red">
                  {t('setup.handicapError')}
                </p>
              )}
            </div>
          ) : (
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
          )}

          <button
            type="button"
            onClick={handleStart}
            disabled={
              isTeamModeActive
                ? teamSlotsIncomplete || teamHasDuplicateHuman || hasInvalidTeamHandicap
                : selectedPlayers.length === 0 ||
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
