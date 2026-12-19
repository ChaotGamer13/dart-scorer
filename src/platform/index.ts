import {
  BackupCreateResult,
  PlatformBridge,
  SaveResult,
  StorageChangeResult,
  StorageInfo,
  UpdateInfo,
} from './PlatformBridge';
import { webBridge } from './webBridge';

let activeBridge: PlatformBridge = webBridge;

export function getPlatformBridge(): PlatformBridge {
  return activeBridge;
}

export function setPlatformBridge(bridge: PlatformBridge): void {
  activeBridge = bridge;
}

export type {
  BackupCreateResult,
  PlatformBridge,
  SaveResult,
  StorageChangeResult,
  StorageInfo,
  UpdateInfo,
};
