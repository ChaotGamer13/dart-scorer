import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  COMPETITIONS_STORAGE_KEY,
  buildLeagueCompetitionRecord,
  buildTournamentCompetitionRecord,
  getCompetitionMetadata,
  isTournamentCompleted,
  sanitizeCompetitionRecord,
} from '../competitions';
import { createTournamentState, recordTournamentMatchWinner } from '../tournamentEngine';
import { createLeagueState, recordLeagueMatchResult } from '../leagueEngine';
import { webBridge } from '../../platform/webBridge';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe('competitions helper & webBridge adapter', () => {
  beforeEach(() => {
    vi.stubGlobal('localStorage', createMemoryStorage());
  });

  it('saves, updates, resumes, transitions active -> completed, and deletes competitions on webBridge', async () => {
    let tState = createTournamentState(
      'Spring Cup',
      [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Cara' },
        { id: 4, name: 'Dan' },
      ],
      {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        seedingMode: 'manual',
        thirdPlaceMatch: true,
      }
    )!;

    // Save initial active tournament
    const activeRecord = buildTournamentCompetitionRecord(tState, '2026-12-21T10:00:00Z');
    expect(activeRecord.status).toBe('active');
    expect(await webBridge.saveCompetition(activeRecord)).toEqual({ ok: true });

    const list1 = await webBridge.listCompetitions();
    expect(list1).toHaveLength(1);
    expect(list1[0].status).toBe('active');
    expect(list1[0].title).toBe('Spring Cup');

    // Finish semifinals and Final, but leave 3rd place open -> STILL active!
    tState = recordTournamentMatchWinner(tState, tState.rounds[0].matches[0].id, 1, '2–0');
    tState = recordTournamentMatchWinner(tState, tState.rounds[0].matches[1].id, 2, '2–1');
    tState = recordTournamentMatchWinner(tState, tState.rounds[1].matches[0].id, 1, '2–0');
    expect(isTournamentCompleted(tState)).toBe(false);

    // Finish 3rd place match -> NOW completed!
    tState = recordTournamentMatchWinner(tState, tState.thirdPlaceMatch!.id, 3, '2–1');
    expect(isTournamentCompleted(tState)).toBe(true);

    const completedRecord = buildTournamentCompetitionRecord(tState, '2026-12-21T11:00:00Z');
    expect(completedRecord.status).toBe('completed');
    expect(await webBridge.saveCompetition(completedRecord)).toEqual({ ok: true });

    const fetched = await webBridge.getCompetition(tState.id);
    expect(fetched?.status).toBe('completed');
    const meta = getCompetitionMetadata(fetched!);
    expect(meta.winnerName).toBe('Alice');
    expect(meta.podiumNames).toEqual(['Alice', 'Bob', 'Cara']);

    // Delete
    expect(await webBridge.deleteCompetition(tState.id)).toEqual({ ok: true });
    expect(await webBridge.getCompetition(tState.id)).toBeNull();
    expect(await webBridge.listCompetitions()).toHaveLength(0);
  });

  it('persists league records and switches status to completed after final match', async () => {
    let lState = createLeagueState(
      'Pub League',
      [
        { id: 1, name: 'Alice' },
        { id: 2, name: 'Bob' },
        { id: 3, name: 'Cara' },
      ],
      {
        mode: 501,
        legsToWin: 2,
        outMode: 'double',
        inMode: 'straight',
        doubleRoundRobin: false,
      }
    )!;

    await webBridge.saveCompetition(buildLeagueCompetitionRecord(lState, '2026-12-21T09:00:00Z'));
    let saved = await webBridge.getCompetition(lState.id);
    expect(saved?.status).toBe('active');
    expect(getCompetitionMetadata(saved!).completedMatches).toBe(0);
    expect(getCompetitionMetadata(saved!).totalMatches).toBe(3);

    for (const m of lState.matches) {
      lState = recordLeagueMatchResult(lState, m.id, m.player1.id, 2, 0);
    }

    await webBridge.saveCompetition(buildLeagueCompetitionRecord(lState, '2026-12-21T09:30:00Z'));
    saved = await webBridge.getCompetition(lState.id);
    expect(saved?.status).toBe('completed');
    expect(getCompetitionMetadata(saved!).completedMatches).toBe(3);
  });

  it('rejects corrupt or invalid competition payloads safely', async () => {
    expect(sanitizeCompetitionRecord(null)).toBeNull();
    expect(sanitizeCompetitionRecord({ id: '', type: 'tournament', status: 'active' })).toBeNull();
    expect(sanitizeCompetitionRecord({ id: 'x', type: 'invalid', status: 'active' })).toBeNull();
    expect(
      sanitizeCompetitionRecord({
        id: 'x',
        type: 'tournament',
        status: 'active',
        payloadJson: '{not valid json',
      })
    ).toBeNull();

    // Corrupt localStorage array is safely filtered without throwing
    localStorage.setItem(
      COMPETITIONS_STORAGE_KEY,
      JSON.stringify([{ bad: true }, 'nope', null])
    );
    expect(await webBridge.listCompetitions()).toEqual([]);

    localStorage.setItem(COMPETITIONS_STORAGE_KEY, '{corrupt json');
    expect(await webBridge.listCompetitions()).toEqual([]);
  });
});
