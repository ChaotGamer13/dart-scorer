# ARCHITECTURE & RULES (Dart Scorer Pro)

Verbindliche Leitplanken für alle zukünftigen Änderungen (insbesondere durch KI-Agenten).

## 1. Plattform-Adapter (Desktop / Tauri v2 vs. Web / PWA)
- **Zentrale Schnittstelle:** Alle Speicher-, Datei-, Match-Historien-, Backup- und Vollbild-Aufrufe MÜSSEN über `getPlatformBridge()` (`src/platform/PlatformBridge.ts`) laufen.
- **Verbot direkter Tauri-Imports:** UI-Komponenten, Screens, Contexts und Hooks dürfen **niemals** `@tauri-apps/*`, `window.__TAURI__` oder `window.__TAURI_INTERNALS__` direkt importieren oder aufrufen.
- **Runtime-Trennung:**
  - `src/platform/runtime.ts` enthält das importfreie `isTauriRuntime()`.
  - `src/platform/tauriBridge.ts` darf ausschließlich **dynamisch** (`await import('./platform/tauriBridge')`) in `src/main.tsx` geladen werden, damit das Web-/PWA-Bundle frei von Tauri-Laufzeitcode bleibt.
  - `src/platform/webBridge.ts` nutzt `localStorage` mit denselben Runtime-Validatoren (`normalizePlayer`, `sanitizeSettings`, `normalizeMatchRecord`, `normalizeActiveMatch` aus `src/lib/storage.ts`).
- **UI-Verhalten:** Desktop-spezifische Tastatur-Badges/Shortcuts mit `useIsDesktop()` (`src/hooks/usePlatform.ts`) von der mobilen Touch-Oberfläche trennen.
- **Fehlerbehandlung:** Keine leeren `catch {}`-Blöcke und keine ungeschützten `.unwrap()`/`.expect()` in Commands; Fehler müssen über `SaveResult` (`{ ok, error }`) oder `console.error(...)` + sicheren Fallback behandelt werden.

## 2. Tauri-Sicherheit, Capabilities & CSP (NICHT ohne Rückfrage aufweichen!)
- **Aktive Capabilities** (`src-tauri/capabilities/default.json`, nur Fenster `main`):
  - `core:default`
  - `core:window:allow-set-fullscreen`
  - `core:window:allow-is-fullscreen`
  - **Keine** `fs`-, `http`-, `shell`- oder `dialog`-Frontend-Permissions aktivieren. Datei-Dialoge und SQLite laufen ausschließlich über typsichere Rust-Commands in `src-tauri/src/main.rs`.
- **Strikte CSP** (`src-tauri/tauri.conf.json`):
  - `default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ipc: http://ipc.localhost`
  - Niemals auf `null` setzen; niemals `'unsafe-eval'` oder `'unsafe-inline'` in `script-src` erlauben.
- **Rust-Validierung** (`src-tauri/src/storage.rs` & `src-tauri/src/main.rs`):
  - Bestehende Limits (`MAX_PLAYERS = 200`, `MAX_PLAYER_NAME_LEN = 50`, JSON-Größenlimits, `mode`-Allowlist `"x01" | "cricket"`, `is_safe_filename` / `is_safe_prefix`, `canonicalize()` + `starts_with()` gegen Symlinks/Path-Traversal) sowie Read-Only-Backup-Checks und `pre-restore`-Snapshots dürfen nicht entfernt werden.

## 3. Zentrale Dart-Regel-Engines & Pflicht-Tests
- **Reine TypeScript-Engines** (keine React-/DOM-Abhängigkeiten):
  - `src/lib/x01Engine.ts` (X01-Regeln, Bust = 3 Darts nach PDC-Standard, `MAX_UNDO_HISTORY = 150`, `undoLastHumanX01Action`)
  - `src/lib/checkout.ts` (Checkout-Solver für Double/Master/Straight-Out & Double-In)
  - `src/lib/botEngine.ts` (Bot-KI, Setup-Ziele, Double-In, explizite Bust-Events)
  - `src/lib/cricketEngine.ts` (Standard & Cut-Throat, MPR ohne tote Marks)
  - `src/lib/statsEngine.ts` (Profil-CRUD & Match-Aggregation)
  - `src/lib/storage.ts` (Validierung, Sanitizing, `MAX_BACKUP_BYTES = 2 MB`)
- **Unit-Tests:**
  - Frontend (Vitest): `src/lib/__tests__/engines.test.ts`, `statsEngine.test.ts`, `storage.test.ts`
  - Rust/SQLite: `#[cfg(test)] mod tests` in `src-tauri/src/storage.rs`
- **Änderungspflicht:** Bei jeder Logik-, Validierungs- oder Adapter-Änderung müssen die zugehörigen Tests erweitert und **alle** Checks grün ausgeführt werden:
  - `npm run typecheck`
  - `npm test`
  - `npm run build` & `npm run build:desktop`
  - `cargo test --manifest-path src-tauri/Cargo.toml` & `cargo check --manifest-path src-tauri/Cargo.toml`
- **Versionierung:** Bei Versions-Updates immer `package.json`, `src-tauri/tauri.conf.json` und `src-tauri/Cargo.toml` synchron anpassen.
- **Wiederkehrende Doku-Pflege:** Bei jedem Milestone-/Release-Abschluss müssen `ARCHITECTURE.md`, `ARCHITECTURE_AND_RULES.md`, `CODE_OF_CONDUCT.md` und `ROADMAP.md` aktiv gegengeprüft und bei strukturellen, sicherheitsrelevanten oder organisatorischen Änderungen aktualisiert werden (inkl. Revisionshistorie).
