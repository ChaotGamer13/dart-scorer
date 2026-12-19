import { useState, useEffect, useCallback, useRef } from 'react';
import {
  CricketMatchPlayerSummary,
  CricketVariant,
  SpielerProfil,
  X01MatchPlayerSummary,
} from '../types';
import { getPlatformBridge } from '../platform';
import {
  applyCricketMatchToProfiles,
  applyX01MatchToProfiles,
  createNewPlayerProfile,
  updatePlayerProfile,
} from '../lib/statsEngine';

export function useProfiles() {
  const bridge = getPlatformBridge();
  const hasSyncLoader = typeof bridge.loadPlayersSync === 'function';

  const [players, setPlayers] = useState<SpielerProfil[]>(() =>
    hasSyncLoader ? bridge.loadPlayersSync!() : []
  );
  const [isHydrated, setIsHydrated] = useState<boolean>(hasSyncLoader);
  const [storageError, setStorageError] = useState<string | null>(null);
  const skipNextSaveRef = useRef<boolean>(!hasSyncLoader);
  const playersRef = useRef<SpielerProfil[]>(players);
  playersRef.current = players;

  // Async hydration for adapters without synchronous loaders (e.g. Desktop IPC)
  useEffect(() => {
    if (hasSyncLoader) return;
    let cancelled = false;
    void bridge
      .loadPlayers()
      .then((loaded) => {
        if (cancelled) return;
        skipNextSaveRef.current = true;
        playersRef.current = loaded;
        setPlayers(loaded);
        setIsHydrated(true);
      })
      .catch(() => {
        if (cancelled) return;
        setStorageError('Spielerprofile konnten nicht geladen werden.');
        setIsHydrated(true);
      });
    return () => {
      cancelled = true;
    };
  }, [bridge, hasSyncLoader]);

  // Persist players whenever they change after hydration
  useEffect(() => {
    if (!isHydrated) return;
    if (skipNextSaveRef.current) {
      skipNextSaveRef.current = false;
      return;
    }
    let cancelled = false;
    void bridge.savePlayers(players).then((res) => {
      if (cancelled) return;
      if (!res.ok) {
        setStorageError(res.error ?? 'Spielerprofile konnten nicht gespeichert werden.');
      } else {
        setStorageError(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [bridge, isHydrated, players]);

  const addPlayer = useCallback((name: string): string | null => {
    const result = createNewPlayerProfile(playersRef.current, name);
    if (!result.ok) return result.error;
    const next = [...playersRef.current, result.player];
    playersRef.current = next;
    setPlayers(next);
    return null;
  }, []);

  const updatePlayer = useCallback((updatedPlayer: SpielerProfil): string | null => {
    const result = updatePlayerProfile(playersRef.current, updatedPlayer);
    if (!result.ok) return result.error;
    playersRef.current = result.players;
    setPlayers(result.players);
    return null;
  }, []);

  const deletePlayer = useCallback((id: number) => {
    setPlayers((prev) => {
      const next = prev.filter((p) => p.id !== id);
      playersRef.current = next;
      return next;
    });
  }, []);

  const importPlayers = useCallback((importedPlayers: SpielerProfil[]) => {
    playersRef.current = importedPlayers;
    setPlayers(importedPlayers);
  }, []);

  const recordX01Match = useCallback((summary: X01MatchPlayerSummary[], winnerId: number) => {
    setPlayers((prev) => {
      const next = applyX01MatchToProfiles(prev, summary, winnerId);
      playersRef.current = next;
      return next;
    });
  }, []);

  const recordCricketMatch = useCallback(
    (
      participantIds: number[],
      winnerId: number,
      options?: { variant?: CricketVariant; summary?: CricketMatchPlayerSummary[] }
    ) => {
      setPlayers((prev) => {
        const next = applyCricketMatchToProfiles(prev, participantIds, winnerId, options);
        playersRef.current = next;
        return next;
      });
    },
    []
  );

  const clearStorageError = useCallback(() => setStorageError(null), []);

  return {
    players,
    isHydrated,
    storageError,
    clearStorageError,
    addPlayer,
    updatePlayer,
    deletePlayer,
    importPlayers,
    recordX01Match,
    recordCricketMatch,
  };
}
