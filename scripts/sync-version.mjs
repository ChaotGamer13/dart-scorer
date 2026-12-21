import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER_REGEX =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

export function normalizeAndValidateVersion(raw) {
  if (typeof raw !== 'string') {
    throw new Error('Version argument must be a string.');
  }
  const clean = raw.trim().replace(/^v/i, '');
  if (!clean || !SEMVER_REGEX.test(clean)) {
    throw new Error(`Invalid SemVer version: "${raw}". Expected e.g. 0.6.0 or 0.6.0-beta.1`);
  }
  return clean;
}

export function syncVersionFiles(rawVersion, rootDir = process.cwd()) {
  const version = normalizeAndValidateVersion(rawVersion);

  const pkgPath = path.join(rootDir, 'package.json');
  const tauriConfPath = path.join(rootDir, 'src-tauri', 'tauri.conf.json');
  const cargoTomlPath = path.join(rootDir, 'src-tauri', 'Cargo.toml');

  // 1. package.json
  const pkgRaw = fs.readFileSync(pkgPath, 'utf8');
  const pkgUpdated = pkgRaw.replace(
    /("version"\s*:\s*")[^"]+(")/,
    `$1${version}$2`
  );
  if (pkgUpdated === pkgRaw && !pkgRaw.includes(`"version": "${version}"`)) {
    throw new Error('Could not find "version" field in package.json');
  }
  fs.writeFileSync(pkgPath, pkgUpdated, 'utf8');

  // 2. src-tauri/tauri.conf.json
  const tauriRaw = fs.readFileSync(tauriConfPath, 'utf8');
  const tauriUpdated = tauriRaw.replace(
    /("version"\s*:\s*")[^"]+(")/,
    `$1${version}$2`
  );
  if (tauriUpdated === tauriRaw && !tauriRaw.includes(`"version": "${version}"`)) {
    throw new Error('Could not find "version" field in src-tauri/tauri.conf.json');
  }
  fs.writeFileSync(tauriConfPath, tauriUpdated, 'utf8');

  // 3. src-tauri/Cargo.toml (only inside [package] section)
  const cargoRaw = fs.readFileSync(cargoTomlPath, 'utf8');
  const cargoUpdated = cargoRaw.replace(
    /(\[package\][\s\S]*?\r?\nversion\s*=\s*")[^"]+(")/,
    `$1${version}$2`
  );
  if (cargoUpdated === cargoRaw && !cargoRaw.includes(`version = "${version}"`)) {
    throw new Error('Could not find [package] version field in src-tauri/Cargo.toml');
  }
  fs.writeFileSync(cargoTomlPath, cargoUpdated, 'utf8');

  return version;
}

const isCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isCli) {
  const input = process.argv[2];
  if (!input) {
    console.error('Usage: npm run version:sync -- <version> (e.g. 0.6.0-beta.1)');
    process.exit(1);
  }
  try {
    const synced = syncVersionFiles(input);
    console.log(`Synchronized version ${synced} across package.json, tauri.conf.json, and Cargo.toml.`);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
