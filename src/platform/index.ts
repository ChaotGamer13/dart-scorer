import { PlatformBridge, SaveResult } from './PlatformBridge';
import { webBridge } from './webBridge';

let activeBridge: PlatformBridge = webBridge;

export function getPlatformBridge(): PlatformBridge {
  return activeBridge;
}

export function setPlatformBridge(bridge: PlatformBridge): void {
  activeBridge = bridge;
}

export type { PlatformBridge, SaveResult };
