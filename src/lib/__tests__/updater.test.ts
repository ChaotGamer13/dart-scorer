import { describe, it, expect, vi, afterEach } from 'vitest';
import { webBridge } from '../../platform/webBridge';
import { getPlatformBridge, setPlatformBridge } from '../../platform';

describe('auto-updater PlatformBridge fallback & offline resilience', () => {
  afterEach(() => {
    setPlatformBridge(webBridge);
    vi.restoreAllMocks();
  });

  it('disables auto-update cleanly on webBridge without throwing', async () => {
    expect(webBridge.supportsAutoUpdate).toBe(false);
    await expect(webBridge.checkForUpdates?.()).resolves.toBeNull();

    const installRes = await webBridge.downloadAndInstallUpdate?.();
    expect(installRes?.ok).toBe(false);
    expect(installRes?.error).toBeDefined();
  });

  it('handles offline/network failures gracefully when bridge returns null or error', async () => {
    const offlineBridge = {
      ...webBridge,
      runtime: 'desktop' as const,
      supportsAutoUpdate: true,
      checkForUpdates: vi.fn(async () => null),
      downloadAndInstallUpdate: vi.fn(async () => ({
        ok: false,
        error: 'Update fehlgeschlagen: Netzwerk nicht erreichbar.',
      })),
    };

    setPlatformBridge(offlineBridge);
    const bridge = getPlatformBridge();

    expect(bridge.supportsAutoUpdate).toBe(true);
    await expect(bridge.checkForUpdates?.()).resolves.toBeNull();

    const res = await bridge.downloadAndInstallUpdate?.();
    expect(res?.ok).toBe(false);
    expect(res?.error).toContain('Netzwerk');
  });
});
