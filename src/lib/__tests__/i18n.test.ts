import { describe, it, expect } from 'vitest';
import { DEFAULT_LANGUAGE, normalizeLanguage, translate } from '../../i18n';
import { defaultSettings, sanitizeSettings } from '../storage';

describe('i18n helpers & persistence', () => {
  it('uses English as default language and normalizes invalid values to en', () => {
    expect(DEFAULT_LANGUAGE).toBe('en');
    expect(defaultSettings.language).toBe('en');
    expect(normalizeLanguage('de')).toBe('de');
    expect(normalizeLanguage('en')).toBe('en');
    expect(normalizeLanguage('fr')).toBe('en');
    expect(normalizeLanguage(null)).toBe('en');
  });

  it('translates keys in EN and DE with parameter interpolation and falls back cleanly', () => {
    expect(translate('en', 'menu.play.title')).toBe('Start Match');
    expect(translate('de', 'menu.play.title')).toBe('Spiel starten');
    expect(translate('en', 'update.available', { version: '0.1.5' })).toBe(
      'Update v0.1.5 available'
    );
    expect(translate('de', 'update.available', { version: '0.1.5' })).toBe(
      'Update auf v0.1.5 verfügbar'
    );
    expect(translate('de', 'non.existent.key')).toBe('non.existent.key');
  });

  it('persists and sanitizes language setting strictly in sanitizeSettings', () => {
    const cleanDe = sanitizeSettings({ language: 'de' }, defaultSettings);
    expect(cleanDe.language).toBe('de');

    const cleanInvalid = sanitizeSettings({ language: 'es' }, defaultSettings);
    expect(cleanInvalid.language).toBe('en');
  });

  it('provides EN and DE translations for Sets & Legs keys', () => {
    const keys = [
      'setup.formatLegsOnly',
      'setup.formatSetsAndLegs',
      'setup.setsToWin',
      'setup.legsPerSet',
      'setup.firstToSets',
      'game.set',
      'game.sets',
      'game.winsX01Sets',
      'tv.setWon',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'setup.formatLegsOnly')).toBe('Legs Only');
    expect(translate('de', 'setup.formatLegsOnly')).toBe('Nur Legs');
    expect(translate('en', 'setup.formatSetsAndLegs')).toBe('Sets & Legs');
    expect(translate('de', 'setup.formatSetsAndLegs')).toBe('Sets & Legs');
    expect(translate('en', 'setup.firstToSets', { count: 3 })).toBe('First to 3 Sets');
    expect(translate('de', 'setup.firstToSets', { count: 3 })).toBe('First to 3 Sets');
    expect(translate('en', 'tv.setWon')).toBe('SET WON');
    expect(translate('de', 'tv.setWon')).toBe('SET GEWONNEN');
  });

  it("provides EN and DE translations for Bob's 27 keys", () => {
    const keys = [
      'menu.bobs27.tag',
      'menu.bobs27.title',
      'menu.bobs27.subtitle',
      'bobs27.title',
      'bobs27.continueBelowZero',
      'bobs27.continueBelowZeroDesc',
      'bobs27.start',
      'bobs27.round',
      'bobs27.target',
      'bobs27.score',
      'bobs27.quickSelect',
      'bobs27.hitsOption',
      'bobs27.missOption',
      'bobs27.gameOver',
      'bobs27.completed',
      'bobs27.bestScore',
      'bobs27.bestRound',
      'bobs27.completionRate',
      'bobs27.hitRate',
      'bobs27.playAgain',
      'bobs27.recentRounds',
      'bobs27.noRoundsYet',
      'tv.bobs27Title',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'bobs27.gameOver')).toBe('Game Over');
    expect(translate('de', 'bobs27.gameOver')).toBe('Game Over');
    expect(translate('de', 'bobs27.continueBelowZero')).toBe('Weiterspielen bei Minus');
    expect(translate('en', 'bobs27.continueBelowZero')).toBe('Continue Below Zero');
  });

  it('provides EN and DE translations for Around the Clock keys', () => {
    const keys = [
      'atc.title',
      'atc.variant',
      'atc.variantAll',
      'atc.variantSingles',
      'atc.variantDoubles',
      'atc.variantTriples',
      'atc.fastTrack',
      'atc.fastTrackDesc',
      'atc.target',
      'atc.darts',
      'atc.hitRate',
      'atc.bestDarts',
      'atc.winsAtc',
      'atc.abortTitle',
      'atc.abortMessage',
      'atc.loading',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'atc.variantAll')).toBe('All Fields (S/D/T)');
    expect(translate('de', 'atc.variantAll')).toBe('Alle Felder (S/D/T)');
    expect(translate('en', 'atc.fastTrack')).toBe('Fast-Track');
    expect(translate('de', 'atc.fastTrack')).toBe('Fast-Track');
  });

  it('provides EN and DE translations for JDC Challenge keys', () => {
    const keys = [
      'menu.jdc.tag',
      'menu.jdc.title',
      'menu.jdc.subtitle',
      'jdc.title',
      'jdc.phase1',
      'jdc.phase2',
      'jdc.phase3',
      'jdc.shanghaiBonus',
      'jdc.completed',
      'jdc.grade',
      'jdc.totalScore',
      'jdc.historyTitle',
      'jdc.historyEmpty',
      'jdc.playAgain',
      'jdc.grade.green',
      'jdc.grade.purple',
      'jdc.grade.yellow',
      'jdc.grade.white',
      'jdc.grade.red',
      'jdc.grade.blue',
      'jdc.grade.brown',
      'jdc.grade.black',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'jdc.title')).toBe('JDC Challenge');
    expect(translate('de', 'jdc.title')).toBe('JDC Challenge');
  });

  it('provides EN and DE translations for Shanghai keys', () => {
    const keys = [
      'shanghai.title',
      'shanghai.range',
      'shanghai.rangeClassic',
      'shanghai.rangeHigh',
      'shanghai.round',
      'shanghai.target',
      'shanghai.banner',
      'shanghai.winsShanghai',
      'shanghai.winsPoints',
      'shanghai.draw',
      'shanghai.drawDesc',
      'shanghai.minPlayers',
      'shanghai.abortTitle',
      'shanghai.abortMessage',
      'shanghai.loading',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'shanghai.banner')).toBe('SHANGHAI!');
    expect(translate('de', 'shanghai.banner')).toBe('SHANGHAI!');
  });

  it('provides EN and DE translations for Killer keys', () => {
    const keys = [
      'killer.title',
      'killer.maxLives',
      'killer.drawNumbers',
      'killer.number',
      'killer.lives',
      'killer.badge',
      'killer.eliminated',
      'killer.charging',
      'killer.attacking',
      'killer.minPlayers',
      'killer.duplicateNumbers',
      'killer.winsKiller',
      'killer.abortTitle',
      'killer.abortMessage',
      'killer.loading',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'killer.drawNumbers')).toBe('Zahlen auslosen');
    expect(translate('en', 'killer.drawNumbers')).toBe('Draw Numbers');
    expect(translate('en', 'killer.badge')).toBe('KILLER');
    expect(translate('de', 'killer.badge')).toBe('KILLER');
  });

  it('provides EN and DE translations for Halve-It keys', () => {
    const keys = [
      'halveit.title',
      'halveit.round',
      'halveit.target',
      'halveit.halved',
      'halveit.targetDouble',
      'halveit.targetTriple',
      'halveit.targetBull',
      'halveit.winsPoints',
      'halveit.draw',
      'halveit.drawDesc',
      'halveit.minPlayers',
      'halveit.abortTitle',
      'halveit.abortMessage',
      'halveit.loading',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'halveit.halved')).toBe('HALVED!');
    expect(translate('de', 'halveit.halved')).toBe('HALBIERT!');
  });

  it('provides EN and DE translations for Cricket Bot keys', () => {
    const keys = ['setup.targetMpr', 'setup.cricketBotDesc', 'game.botBadge'] as const;
    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }
    expect(translate('en', 'setup.targetMpr')).toBe('Target MPR');
    expect(translate('de', 'setup.targetMpr')).toBe('Ziel-MPR');
  });

  it('provides EN and DE translations for Stats time-range filter and Head-to-Head keys', () => {
    const keys = [
      'stats.tabOverview',
      'stats.tabH2h',
      'stats.rangeToday',
      'stats.range30d',
      'stats.rangeYear',
      'stats.rangeAll',
      'stats.rangeEmptyTitle',
      'stats.rangeEmptyDesc',
      'stats.h2hPlayerA',
      'stats.h2hPlayerB',
      'stats.h2hSamePlayer',
      'stats.h2hEmpty',
      'stats.h2hDuels',
      'stats.h2hStreak',
      'stats.h2hStreakValue',
      'stats.h2hNoStreak',
      'stats.h2hComparison',
      'stats.h2hMatchesTitle',
      'stats.h2hOtherWinner',
      'stats.h2hX01Avg',
      'stats.h2hFirst9Avg',
      'stats.h2hBestVisit',
      'stats.h2hBestCheckout',
      'stats.h2hCricketMpr',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'stats.rangeToday')).toBe('Heute');
    expect(translate('en', 'stats.rangeToday')).toBe('Today');
    expect(translate('de', 'stats.range30d')).toBe('Letzte 30 Tage');
    expect(translate('en', 'stats.range30d')).toBe('Last 30 Days');
    expect(translate('de', 'stats.rangeYear')).toBe('Dieses Jahr');
    expect(translate('en', 'stats.rangeYear')).toBe('This Year');
    expect(translate('de', 'stats.rangeAll')).toBe('Alle Zeit');
    expect(translate('en', 'stats.rangeAll')).toBe('All Time');
    expect(translate('de', 'stats.tabH2h')).toBe('Kopf-an-Kopf (H2H)');
    expect(translate('en', 'stats.tabH2h')).toBe('Head-to-Head (H2H)');
    expect(translate('de', 'stats.h2hEmpty', { a: 'Alice', b: 'Bob' })).toContain('Alice');
    expect(translate('en', 'stats.h2hDuels', { count: 5 })).toContain('5');
  });

  it('provides EN and DE translations for Dartboard Heatmap and Double Breakdown keys', () => {
    const keys = [
      'stats.heatmapTitle',
      'stats.heatmapAll',
      'stats.heatmapTriples',
      'stats.heatmapDoubles',
      'stats.heatmapEmpty',
      'stats.heatmapHits',
      'stats.doublesTitle',
      'stats.doublesEmpty',
      'stats.doublesField',
      'stats.doublesAttempts',
      'stats.doublesHits',
      'stats.doublesRate',
      'stats.doublesFavorite',
      'stats.doublesPractice',
      'stats.doublesMisses',
      'stats.detailTabStats',
      'stats.detailTabHeatmap',
      'stats.detailNoHeatmap',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'stats.heatmapAll')).toBe('Alle Würfe');
    expect(translate('en', 'stats.heatmapAll')).toBe('All Throws');
    expect(translate('de', 'stats.heatmapTriples')).toBe('Nur Triples');
    expect(translate('de', 'stats.heatmapDoubles')).toBe('Nur Doubles');
    expect(translate('de', 'stats.doublesFavorite')).toBe('Lieblingsdoppel');
    expect(translate('de', 'stats.doublesPractice')).toBe('Trainings-Doppel');
  });

  it('provides EN and DE translations for Match Card export keys', () => {
    const keys = [
      'matchCard.savePng',
      'matchCard.copyImage',
      'matchCard.saving',
      'matchCard.copiedToast',
      'matchCard.savedToast',
      'matchCard.copyUnsupported',
      'matchCard.exportError',
      'matchCard.winnerBadge',
      'matchCard.brandSubtitle',
      'matchCard.avg',
      'matchCard.first9',
      'matchCard.coPct',
      'matchCard.count180',
      'matchCard.bestCo',
      'matchCard.mpr',
      'matchCard.marks',
      'matchCard.score',
      'matchCard.darts',
      'matchCard.legs',
      'matchCard.sets',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'matchCard.savePng')).toBe('Als PNG speichern');
    expect(translate('en', 'matchCard.savePng')).toBe('Save as PNG');
    expect(translate('de', 'matchCard.copyImage')).toBe('In Zwischenablage kopieren');
    expect(translate('en', 'matchCard.copyImage')).toBe('Copy to Clipboard');
  });

  it('provides EN and DE translations for common.redo', () => {
    expect(translate('en', 'common.redo')).toBe('Redo');
    expect(translate('de', 'common.redo')).toBe('Wiederholen');
  });

  it('provides EN and DE translations for keybindings and player profile metadata keys', () => {
    const keys = [
      'settings.keybindings',
      'settings.keybindingsDesc',
      'settings.keybindingsPresetNumpad',
      'settings.keybindingsReset',
      'settings.keybindingsListening',
      'settings.keybindingsConflict',
      'settings.keyAction.single',
      'settings.keyAction.double',
      'settings.keyAction.triple',
      'settings.keyAction.bull',
      'settings.keyAction.miss',
      'settings.keyAction.undo',
      'settings.keyAction.redo',
      'edit.nickname',
      'edit.nicknamePlaceholder',
      'edit.avatarIcon',
      'edit.playerColor',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'settings.keybindings')).toBe('Tastatur- & Numpad-Belegung');
    expect(translate('en', 'settings.keybindings')).toBe('Keyboard & Numpad Bindings');
    expect(translate('de', 'settings.keybindingsConflict', { key: 'T', action: 'Triple' })).toContain('T');
  });

  it('provides EN and DE translations for extended K.O. tournament options', () => {
    const keys = [
      'tournament.discipline',
      'tournament.disciplineX01',
      'tournament.disciplineCricket',
      'tournament.format',
      'tournament.format1v1',
      'tournament.format2v2',
      'tournament.teams',
      'tournament.minTeams',
      'tournament.addTeam',
      'tournament.teamNamePlaceholder',
      'tournament.teamMember1',
      'tournament.teamMember2',
      'tournament.teamIncomplete',
      'tournament.distance',
      'tournament.distanceLegs',
      'tournament.distanceSets',
      'tournament.setsToWin',
      'tournament.legsPerSet',
      'tournament.customFinalDistance',
      'tournament.customFinalDistanceDesc',
      'tournament.finalDistance',
      'tournament.seeding',
      'tournament.seedShuffle',
      'tournament.seedManual',
      'tournament.seedAverage',
      'tournament.seedUp',
      'tournament.seedDown',
      'tournament.seedHintManual',
      'tournament.seedHintAverage',
      'tournament.thirdPlaceToggle',
      'tournament.thirdPlace',
      'tournament.thirdPlaceShort',
      'tournament.podium',
      'tournament.place1',
      'tournament.place2',
      'tournament.place3',
      'tournament.bestOfLegs',
      'tournament.bestOfSets',
      'tournament.createAndStart',
      'tournament.botTag',
      'tournament.guestTag',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'tournament.thirdPlace')).toBe('3rd Place Match');
    expect(translate('de', 'tournament.thirdPlace')).toBe('Spiel um Platz 3');
    expect(translate('en', 'tournament.bestOfSets', { sets: 3, legs: 3 })).toBe('Bo3 Sets · Bo3 Legs');
    expect(translate('de', 'tournament.bestOfLegs', { count: 5 })).toBe('Best of 5 Legs');
  });

  it('provides EN and DE translations for extended League options', () => {
    const keys = [
      'league.title',
      'league.singleRound',
      'league.doubleRound',
      'league.participants',
      'league.minPlayers',
      'league.sets',
      'league.avg',
      'league.mpr',
      'league.round',
      'league.firstLeg',
      'league.returnLeg',
      'league.bye',
      'league.byeHint',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'league.round', { n: 3 })).toBe('Spieltag 3');
    expect(translate('en', 'league.round', { n: 3 })).toBe('Matchday 3');
    expect(translate('de', 'league.firstLeg')).toBe('Hinrunde');
    expect(translate('en', 'league.firstLeg')).toBe('First Leg');
    expect(translate('de', 'league.bye')).toBe('Spielfrei');
    expect(translate('en', 'league.bye')).toBe('BYE');
  });

  it('provides EN and DE translations for competition archive and resume keys', () => {
    const keys = [
      'comp.tabNew',
      'comp.tabActive',
      'comp.tabArchive',
      'comp.resume',
      'comp.view',
      'comp.readOnly',
      'comp.backToArchive',
      'comp.emptyActive',
      'comp.emptyArchive',
      'comp.typeTournament',
      'comp.typeLeague',
      'comp.playersCount',
      'comp.progressFinal',
      'comp.progressMatchday',
      'comp.progressMatches',
      'comp.winner',
      'comp.deleteTitle',
      'comp.deleteMessage',
      'comp.deleteBtn',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'comp.resume')).toBe('Resume');
    expect(translate('de', 'comp.resume')).toBe('Fortsetzen');
    expect(translate('de', 'comp.progressMatchday', { current: 4, total: 10 })).toBe('Spieltag 4/10');
  });

  it('provides EN and DE translations for TV Broadcast Next Up keys', () => {
    const keys = [
      'tv.nextUp',
      'tv.tournamentCompleted',
      'tv.leagueCompleted',
      'tv.standingsPart1',
      'tv.standingsPart2',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'tv.nextUp')).toBe('Next Up');
    expect(translate('de', 'tv.nextUp')).toBe('Nächstes Match');
    expect(translate('de', 'tv.standingsPart1', { max: 8 })).toBe('Tabelle (1–8)');
  });

  it('provides EN and DE translations for PNG export keys', () => {
    const keys = [
      'comp.exportPng',
      'comp.exportTitle',
      'comp.savedToPath',
      'comp.statusLive',
      'comp.statusFinal',
      'comp.highlightLeader',
      'comp.highlightBestAvg',
      'comp.highlightBestMpr',
      'comp.highlightMatches',
      'comp.exportCancelled',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('de', 'comp.exportPng')).toBe('Als PNG exportieren');
    expect(translate('en', 'comp.exportPng')).toBe('Export PNG');
    expect(translate('de', 'comp.savedToPath', { path: 'C:\\a.png' })).toContain('C:\\a.png');
  });

  it('provides EN and DE translations for the restructured Main Menu and Training submenu', () => {
    const keys = [
      'footer.training',
      'menu.dashboardSubtitle',
      'menu.play.shortLabel',
      'menu.tournament.shortLabel',
      'menu.training.tag',
      'menu.training.title',
      'menu.training.shortLabel',
      'menu.training.subtitle',
      'menu.profiles.shortLabel',
      'menu.settings.shortLabel',
      'training.eyebrow',
      'training.title',
      'training.subtitle',
    ] as const;

    for (const key of keys) {
      expect(translate('en', key)).not.toBe(key);
      expect(translate('de', key)).not.toBe(key);
    }

    expect(translate('en', 'menu.dashboardSubtitle')).toContain('1–5');
    expect(translate('de', 'menu.dashboardSubtitle')).toContain('1–5');
    expect(translate('en', 'training.subtitle')).toContain('1–5');
    expect(translate('de', 'training.subtitle')).toContain('1–5');
    expect(translate('en', 'menu.training.title')).toBe('Training');
    expect(translate('de', 'menu.training.title')).toBe('Training');
  });

  it('provides plain-text game mode and Out/In rule labels in EN and DE', () => {
    expect(translate('en', 'atc.title')).toBe('Around the Clock');
    expect(translate('de', 'atc.title')).toBe('Around the Clock');
    expect(translate('en', 'shanghai.title')).toBe('Shanghai');
    expect(translate('de', 'shanghai.title')).toBe('Shanghai');
    expect(translate('en', 'killer.title')).toBe('Killer');
    expect(translate('de', 'killer.title')).toBe('Killer');
    expect(translate('en', 'halveit.title')).toBe('Halve-It');
    expect(translate('de', 'halveit.title')).toBe('Halve-It');

    const ruleKeys = [
      ['setup.outDouble', 'Double-Out'],
      ['setup.outStraight', 'Straight-Out'],
      ['setup.outMaster', 'Master-Out'],
      ['setup.inStraight', 'Straight-In'],
      ['setup.inDouble', 'Double-In'],
    ] as const;

    for (const [key, expected] of ruleKeys) {
      expect(translate('en', key)).toBe(expected);
      expect(translate('de', key)).toBe(expected);
    }
  });

  it('provides EN and DE translations for redesigned Profile KPI and win badges', () => {
    expect(translate('en', 'profiles.kpiAvg')).toBe('3-Dart Avg');
    expect(translate('de', 'profiles.kpiAvg')).toBe('3-Dart Avg');
    expect(translate('en', 'profiles.kpiCheckout')).toBe('Checkout %');
    expect(translate('de', 'profiles.kpiCheckout')).toBe('Checkout %');
    expect(translate('en', 'profiles.kpi180s')).toBe('180s');
    expect(translate('de', 'profiles.kpi180s')).toBe('180er');
    expect(translate('en', 'profiles.winsShort')).toBe('W');
    expect(translate('de', 'profiles.winsShort')).toBe('S');
  });

  it('provides EN and DE translations for in-match Last Turn and Checkout labels', () => {
    expect(translate('en', 'game.lastTurn')).toBe('Last Turn');
    expect(translate('de', 'game.lastTurn')).toBe('Letzter Zug');
    expect(translate('en', 'game.checkoutRoute')).toBe('Checkout');
    expect(translate('de', 'game.checkoutRoute')).toBe('Finish-Weg');
  });
});
