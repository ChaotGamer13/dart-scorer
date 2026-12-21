# ARCHITECTURE & RULES (Dart Scorer Pro)

Verbindliche technische Leitplanken für den Projektstand **`v0.6.5`** (insbesondere für KI-Agenten und neue Mitwirkende).

> **Verwandte Dokumente:** Siehe [`ARCHITECTURE.md`](ARCHITECTURE.md) für die Architektur-Übersicht und den Datenfluss, [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) für den Verhaltenskodex, [`DOCS_REVIEW_CHECKLIST.md`](DOCS_REVIEW_CHECKLIST.md) für das verbindliche Release-/Milestone-Doku-Gate, [`ROADMAP.md`](ROADMAP.md) für geplante Milestones und [`README.md`](README.md) für den Schnellstart.

---

## 1. Dual-Target-Architektur & Plattform-Adapter (`PlatformBridge`)

Dart Scorer Pro liefert aus **einer** React 19 / TypeScript (Strict) / Tailwind CSS v4 / Vite 6 Codebasis zwei Laufzeitziele:
- **Desktop-App (Tauri v2 + Rust + SQLite):** Build via `npm run build:desktop` (`--mode desktop`, ohne Service Worker), gebündelt über `npm run desktop:build`.
- **Web / Android PWA:** Build via `npm run build` mit `vite-plugin-pwa` (Offline-Service-Worker), vollständig frei von Tauri-Laufzeitcode.

### Verbindliche Bridge-Regeln
- **Zentrale Schnittstelle:** Alle Speicher-, Datei-, Match-Historien-, Active-Match-, Backup-, Bildexport-, Vollbild-, Zweitmonitor-TV-Scoreboard- und Auto-Updater-Aufrufe MÜSSEN über `getPlatformBridge()` ([`src/platform/index.ts`](src/platform/index.ts), Vertrag in [`src/platform/PlatformBridge.ts`](src/platform/PlatformBridge.ts)) laufen.
- **Verbot direkter Tauri-Imports:** UI-Komponenten, Screens, Contexts und Hooks dürfen **niemals** `@tauri-apps/*`, `window.__TAURI__` oder `window.__TAURI_INTERNALS__` direkt importieren oder aufrufen. Der einzige erlaubte Ort für `@tauri-apps/*`-Imports ist [`src/platform/tauriBridge.ts`](src/platform/tauriBridge.ts).
- **Runtime-Trennung:**
  - [`src/platform/runtime.ts`](src/platform/runtime.ts) enthält das importfreie `isTauriRuntime()`.
  - [`src/platform/tauriBridge.ts`](src/platform/tauriBridge.ts) darf ausschließlich **dynamisch** (`await import('./platform/tauriBridge')`) in [`src/main.tsx`](src/main.tsx) geladen werden, damit das Web-/PWA-Bundle frei von Tauri-Laufzeitcode bleibt.
  - [`src/platform/webBridge.ts`](src/platform/webBridge.ts) nutzt `localStorage` (`MAX_WEB_MATCHES = 500`) mit denselben Runtime-Validatoren (`normalizePlayer`, `sanitizeSettings`, `normalizeMatchRecord`, `normalizeActiveMatch` aus [`src/lib/storage.ts`](src/lib/storage.ts)). Scoreboard- und Auto-Update-Aufrufe sind dort sichere No-Ops (`supportsScoreboard: false`, `supportsAutoUpdate: false`).
- **UI-Verhalten:** Desktop-spezifische Tastatur-Badges/Shortcuts mit `useIsDesktop()` ([`src/hooks/usePlatform.ts`](src/hooks/usePlatform.ts)) von der mobilen Touch-Oberfläche trennen.
- **Fehlerbehandlung:** Keine leeren `catch {}`-Blöcke und keine ungeschützten `.unwrap()`/`.expect()` in Tauri-Commands; Fehler müssen über `SaveResult` (`{ ok, error }`) oder `console.error(...)` / `console.warn(...)` + sicheren Fallback behandelt werden.

---

## 2. Tauri-Sicherheit, Capabilities & CSP (NICHT ohne Rückfrage aufweichen!)

- **Aktive Capabilities:**
  - [`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json) (`windows: ["main", "scoreboard"]`):
    - `core:default`
    - `core:window:allow-set-fullscreen`
    - `core:window:allow-is-fullscreen`
    - `core:event:default`
  - [`src-tauri/capabilities/main-window.json`](src-tauri/capabilities/main-window.json) (`windows: ["main"]`):
    - `core:webview:allow-create-webview-window`
    - `core:window:allow-close`
    - `updater:default`
    - `process:allow-restart`
    - `window-state:default`
  - **Keine** `fs`-, `http`-, `shell`- oder `dialog`-Frontend-Permissions aktivieren. Datei-Dialoge, Ordner-Auswahl und SQLite laufen ausschließlich über typsichere Rust-Commands in [`src-tauri/src/main.rs`](src-tauri/src/main.rs).
- **Strikte CSP** ([`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json)):
  - `default-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' ipc: http://ipc.localhost https://github.com https://objects.githubusercontent.com`
  - Die beiden GitHub-Hosts in `connect-src` dienen ausschließlich dem signierten `tauri-plugin-updater` (`latest.json` und Release-Artefakte).
  - Niemals auf `null` setzen; niemals `'unsafe-eval'` oder `'unsafe-inline'` in `script-src` erlauben.
- **Rust-Validierung** ([`src-tauri/src/storage.rs`](src-tauri/src/storage.rs) & [`src-tauri/src/main.rs`](src-tauri/src/main.rs)):
  - Bestehende Limits (`MAX_PLAYERS = 200`, `MAX_PLAYER_NAME_LEN = 50`, `MAX_PLAYERS_JSON_BYTES = 2 MB`, `MAX_SETTINGS_JSON_BYTES = 64 KB`, `MAX_MATCH_JSON_BYTES = 256 KB`, `MAX_ACTIVE_MATCH_JSON_BYTES = 2 MB`, `MAX_PLAYED_AT_LEN = 40`, `MAX_FILENAME_LEN = 100`, `MAX_BACKUPS = 10`, `MAX_COMPETITION_ID_LEN = 64`, `MAX_COMPETITION_TITLE_LEN = 80`, `MAX_COMPETITION_PAYLOAD_BYTES = 1 MB`, `MAX_COMPETITIONS_LIST = 200`), `mode`-Allowlist (`"x01" | "cricket"`), `competitions`-Allowlists (`type`: `"tournament" | "league"`, `status`: `"active" | "completed"`), `is_safe_filename` / `is_safe_prefix` / `is_safe_export_name` / `is_safe_export_name_ext`, PNG-Magic-Byte-Prüfung in `save_png_file` (`MAX_PNG_BYTES = 10 MB`), `canonicalize()` + `starts_with()` gegen Symlinks/Path-Traversal, `PRAGMA integrity_check;` (`verify_integrity`) beim Öffnen und beim Read-Only-Backup-Check, idempotente Schema-Migrationen (`CURRENT_SCHEMA_VERSION = 4`, `v0.1` → `v0.2` → `v0.3` → `v4` mit Tabelle `competitions`) sowie `pre-restore`-Snapshots dürfen nicht entfernt werden.

---

## 3. UI-, Layout-, Sync-, Audio- & i18n-Leitplanken (`v0.3.0`)

- **Alle 19 Screens** ([`src/screens/`](src/screens/)):
  - Navigation & System: `WelcomeScreen.tsx`, `MainMenu.tsx`, `TrainingMenu.tsx`, `GameSetup.tsx`, `ProfileManager.tsx`, `SettingsScreen.tsx`, `StatisticsScreen.tsx`, `TournamentScreen.tsx`, `ScoreboardScreen.tsx`
  - Match- & Party-Modi: `GameScreen.tsx` (X01), `CricketScreen.tsx`, `AroundTheClockScreen.tsx`, `ShanghaiScreen.tsx`, `KillerScreen.tsx`, `HalveItScreen.tsx`
  - Solo-Training: `CheckoutTrainerScreen.tsx`, `Bobs27Screen.tsx`, `JdcChallengeScreen.tsx`, `CustomSegmentScreen.tsx`
- **No-Scroll-Desktop-Layout (`100dvh`):**
  - Aktive Match-Screens (`GameScreen`, `CricketScreen`, `AroundTheClockScreen`, `ShanghaiScreen`, `KillerScreen`, `HalveItScreen`) und `ScoreboardScreen` nutzen `h-[100dvh] max-h-[100dvh] overflow-hidden`, damit am Oche kein vertikales Scrollen entsteht.
- **Multi-Step-Undo/Redo:**
  - Snapshot-basiertes Undo/Redo über `MAX_UNDO_HISTORY = 150` ([`src/lib/constants.ts`](src/lib/constants.ts)) und `redoStack` in den Regel-Engines, gekoppelt an [`src/hooks/useUndoShortcut.ts`](src/hooks/useUndoShortcut.ts).
  - Neue Mutationen müssen den `redoStack` konsistent leeren; Undo/Redo-Verhalten wird durch [`src/lib/__tests__/redoStack.test.ts`](src/lib/__tests__/redoStack.test.ts) abgesichert.
- **Zweitmonitor-TV-Scoreboard-Sync (Desktop):**
  - Eigenes `WebviewWindow` mit Label `scoreboard` und URL `/?view=scoreboard` (wird in [`src/main.tsx`](src/main.tsx) direkt auf [`src/screens/ScoreboardScreen.tsx`](src/screens/ScoreboardScreen.tsx) gemountet).
  - Synchronisation über Tauri-Events `dart-scorer:scoreboard-state` und `dart-scorer:scoreboard-ready` in [`src/platform/tauriBridge.ts`](src/platform/tauriBridge.ts).
  - Eingehende Payloads müssen **immer** durch `validateScoreboardState` ([`src/lib/scoreboard.ts`](src/lib/scoreboard.ts)) validiert werden.
- **i18n (EN / DE):**
  - Synchronisierte Sprachdateien [`src/i18n/en.ts`](src/i18n/en.ts) und [`src/i18n/de.ts`](src/i18n/de.ts) mit `DEFAULT_LANGUAGE = 'en'` ([`src/i18n/index.ts`](src/i18n/index.ts)) und Hook [`src/hooks/useI18n.ts`](src/hooks/useI18n.ts).
  - Neue UI-Texte müssen in beiden Sprachen ergänzt werden (geprüft durch [`src/lib/__tests__/i18n.test.ts`](src/lib/__tests__/i18n.test.ts)).
- **Web-Audio-Synthesizer:**
  - [`src/lib/sounds.ts`](src/lib/sounds.ts) erzeugt alle Effekte (`click`, `hit`, `bust`, `win`) ausschließlich synthetisch über die native Web Audio API (`AudioContext` / `OscillatorNode`).
  - Keine externen, urheberrechtlich geschützten Audio-Dateien oder Announcer-Samples einbinden.

---

## 4. Zentrale Dart-Regel-Engines & Pflicht-Tests

### Reine TypeScript-Engines (`src/lib/`, ohne React-/DOM-Abhängigkeiten)
- **Match- & Party-Modi:** `x01Engine.ts`, `checkout.ts`, `botEngine.ts`, `cricketEngine.ts`, `cricketBotEngine.ts`, `visitHistory.ts`, `aroundTheClockEngine.ts`, `shanghaiEngine.ts`, `killerEngine.ts`, `halveItEngine.ts`
- **Solo-Training:** `checkoutTrainerEngine.ts`, `bobs27Engine.ts`, `jdcChallengeEngine.ts`, `customSegmentEngine.ts`
- **Turnier & Liga:** `tournamentEngine.ts`, `leagueEngine.ts`, `competitions.ts`, `playerOrder.ts`
- **Statistik & Export:** `statsEngine.ts`, `dartboardStats.ts`, `dartboardGeometry.ts`, `matchCard.ts`, `matchCardCanvas.ts`, `competitionCard.ts`, `competitionCardCanvas.ts` *(Canvas-Rendering für PNG-Export)*
- **UX, Audio & System:** `constants.ts`, `keybindings.ts`, `menuNavigation.ts`, `playerProfileMeta.ts`, `scoreboard.ts`, `sounds.ts`, `storage.ts`, `version.ts`, `visitSummary.ts`

### Tests (Stand `v0.6.5`: 34 Vitest-Suiten / 262 Unit-Tests, 4 Playwright-E2E-Specs & 10 Rust/SQLite-Tests)
- **Frontend (`src/lib/__tests__/`):**
  1. `aroundTheClockEngine.test.ts` (5 Tests)
  2. `bobs27Engine.test.ts` (7 Tests)
  3. `checkoutTrainerEngine.test.ts` (4 Tests)
  4. `cricketBotEngine.test.ts` (5 Tests)
  5. `customSegmentEngine.test.ts` (8 Tests)
  6. `dartboardGeometry.test.ts` (6 Tests)
  7. `dartboardStats.test.ts` (6 Tests)
  8. `engines.test.ts` (29 Tests)
  9. `halveItEngine.test.ts` (4 Tests)
  10. `i18n.test.ts` (16 Tests)
  11. `jdcChallengeEngine.test.ts` (5 Tests)
  12. `keybindingsAndProfiles.test.ts` (10 Tests)
  13. `killerEngine.test.ts` (5 Tests)
  14. `leagueEngine.test.ts` (5 Tests)
  15. `matchCard.test.ts` (12 Tests)
  16. `playerOrder.test.ts` (3 Tests)
  17. `redoStack.test.ts` (13 Tests)
  18. `scoreboard.test.ts` (14 Tests)
  19. `shanghaiEngine.test.ts` (5 Tests)
  20. `statsEngine.test.ts` (8 Tests)
  21. `storage.test.ts` (5 Tests)
  22. `teamMode.test.ts` (9 Tests)
  23. `tournamentEngine.test.ts` (7 Tests)
  24. `updater.test.ts` (2 Tests)
  25. `visitHistory.test.ts` (10 Tests)
  26. `x01Handicap.test.ts` (10 Tests)
  27. `competitions.test.ts` (3 Tests)
  28. `competitionCard.test.ts` (4 Tests)
  29. `version.test.ts` (3 Tests)
  30. `menuNavigation.test.ts` (5 Tests)
  31. `setupScreens.test.tsx` (2 Tests)
  32. `profilesScreen.test.tsx` (1 Test)
  33. `visitSummary.test.ts` (5 Tests)
  34. `gameScreenPolish.test.tsx` (3 Tests)
- **Playwright E2E (`e2e/`, Web/PWA Target, isoliert via [`vitest.config.ts`](vitest.config.ts)):**
  - `x01-undo-redo.spec.ts`, `cricket.spec.ts`, `match-resume.spec.ts`, `profiles-settings.spec.ts` (Konfiguration in [`playwright.config.ts`](playwright.config.ts)).
- **Rust / SQLite:** 10 `#[cfg(test)]`-Tests in [`src-tauri/src/storage.rs`](src-tauri/src/storage.rs) (inkl. Fresh Install `v4`, Migration `v0.1 → v4`, `v0.2 → v4`, `v0.5.0 (v3) → v4` mit `competitions`-Tabelle, Idempotenz & `PRAGMA integrity_check`-Korruptionserkennung).

### Pflicht-Checks vor Abschluss einer Änderung
- `npm run typecheck`
- `npm test`
- `npm run build` (Web/PWA)
- `npm run build:desktop` (Desktop-Frontend ohne Service Worker)
- `npm run test:e2e` (Playwright E2E-Smoke-Tests gegen Web/PWA-Build)
- Bei Rust-/SQLite-/Tauri-Änderungen zusätzlich:
  - `cargo test --manifest-path src-tauri/Cargo.toml`
  - `cargo check --manifest-path src-tauri/Cargo.toml`

### Versionierung & Dokumentationspflege
- **Versionierung:** Bei Versions-Updates immer [`package.json`](package.json), [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) und [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml) synchron anpassen.
- **Wiederkehrende Doku-Pflege (Release-Gate):** Vor jedem Milestone-/Release-Merge muss [`DOCS_REVIEW_CHECKLIST.md`](DOCS_REVIEW_CHECKLIST.md) vollständig abgehakt werden (verankert in [`.github/pull_request_template.md`](.github/pull_request_template.md)). Dabei werden [`README.md`](README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md), [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) und [`ROADMAP.md`](ROADMAP.md) aktiv gegen die Codebasis geprüft und bei Änderungen aktualisiert (inkl. Revisionshistorie).

---

## 5. Revisionshistorie

| Version | Datum | Änderung |
| :--- | :--- | :--- |
| `v0.6.5` | 2026-12-22 | Release-Vorbereitung `v0.6.5`: 5-Kachel-Pyramiden-Hauptmenü (`3+2`-Layout) & eigener `TrainingMenu`-Screen (19 Screens gesamt), fluid-responsive WQHD-Skalierung (`100dvh`) mit Klartext-Labels in allen Setup-Screens, farblich differenzierte 3-Zonen-Profilkarten (`PLAYER_CARD_ACCENT_PALETTE`), ergonomischer In-Match-Scoreboard-Feinschliff (Außenränder, größere Mitspieler-Karten, prominente 3-Dart-Aufnahme-Summe, Checkout-Routen-Pills) sowie 34 Vitest-Suiten (262 Unit-Tests), 4 Playwright-E2E-Specs & 10 Rust-Tests. |
| `v0.6.0` | 2026-12-21 | Release-Vorbereitung `v0.6.0`: Pro-K.O.-Turniere (X01/Cricket, 2v2, Sets & Legs, Custom Final-Distanz, Seeding, Platz 3 & Podium), erweiterte Ligen (3–16 Spieler, Hin-/Rückrunde, Circle-Method-Byes, H2H-Tiebreaker), SQLite-Schema `v4` (`competitions`) & Archiv/Fortsetzen über `PlatformBridge`, TV-Scoreboard Broadcast/„Next Up“-Modus, Offline `1600×900` Broadcast-PNG-Export inkl. `save_png_file`, Version-Sync (`scripts/sync-version.mjs`) sowie 29 Vitest-Suiten (240 Unit-Tests) & 10 Rust-Tests. |
| `v0.5.0` | 2026-12-21 | Release-Vorbereitung `v0.5.0`: X01-Handicap (`101–1001`), 2v2-Team-Modus für X01 & Cricket (`A1 → B1 → A2 → B2`), Aufnahme-Verlauf & 1-Runden-Direktkorrektur (`visitHistory.ts`), interaktives SVG-Dartboard (`dartboardGeometry.ts`, `InteractiveDartboard.tsx`, Touch-Zoom-Lupe) sowie 26 Vitest-Suiten (213 Unit-Tests). |
| `v0.4.0` | 2026-12-21 | Release-Vorbereitung `v0.4.0`: SQLite-Integritätsprüfung (`PRAGMA integrity_check`) & `v0.1→v0.2→v0.3`-Migrationen (9 Rust-Tests), Playwright-E2E-Smoke-Tests (4 Specs), GitHub Actions CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) & automatisierte Release Notes ([`.github/release.yml`](.github/release.yml)). |
| `v0.3.0` | 2026-12-21 | Synchronisation auf den echten Codebasis-Stand von `v0.3.0`: Dual-Target-Architektur, vollständiger `PlatformBridge`-Vertrag, beide Capability-Dateien (`default.json` & `main-window.json`), aktuelle CSP inkl. Updater-Hosts, alle 18 Screens, No-Scroll-Layout (`100dvh`), Multi-Step-Undo/Redo, Zweitmonitor-TV-Scoreboard-Sync, i18n EN/DE, Web-Audio-Synthesizer sowie alle 22 Vitest-Testsuites (178 Tests). |
| `v0.2.x` | — | Ursprüngliche Fassung der verbindlichen Leitplanken. |
