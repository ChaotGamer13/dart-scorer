import { useCallback } from 'react';
import { getPlatformBridge } from '../platform';

export function useIsDesktop(): boolean {
  return getPlatformBridge().runtime === 'desktop';
}

export function useFullscreenToggle(): () => Promise<boolean> {
  return useCallback(async () => {
    const bridge = getPlatformBridge();
    if (bridge.toggleFullscreen) {
      try {
        return await bridge.toggleFullscreen();
      } catch {
        return false;
      }
    }
    if (typeof document === 'undefined') return false;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        return true;
      }
      await document.exitFullscreen();
      return false;
    } catch {
      return false;
    }
  }, []);
}
