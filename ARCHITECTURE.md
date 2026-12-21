# Architecture — Dart Scorer Pro

Overview of the **`v0.6.5`** system architecture for external developers and contributors.
For binding engineering guardrails, security limits, and mandatory checks, see [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md). For community guidelines, see [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md).

> **Maintenance Note:** Keep this document synchronized with [`ROADMAP.md`](ROADMAP.md) and [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) at every milestone and release.

---

## 1. System Overview & Dual-Target Design

**Dart Scorer Pro** is an offline-first **Dart Scorer & Training Terminal** built from a single **React 19 + TypeScript (Strict) + Tailwind CSS v4 + Vite 6** codebase targeting two runtimes:

1. **Desktop App (Tauri v2 + Rust + SQLite):** Native application with bundled SQLite (`WAL` mode), automatic rolling backups, window-state persistence, a dedicated second-monitor TV scoreboard window, and signed auto-updates.
2. **Web / Android PWA:** Offline-ready Progressive Web App (`vite-plugin-pwa`) using `localStorage` via `webBridge` and the Screen Wake Lock API — completely free of Tauri runtime code.

---

## 2. Layered Architecture & Data Flow

```mermaid
flowchart TD
    UI["Screens & Components (React 19, Tailwind v4, 19 Screens)"]
    Hooks["Hooks & Context (SettingsContext, useProfiles, useX01Game, useCricketGame, useI18n, ...)"]
    Engines["Pure TS Engines (src/lib/*.ts — zero React/DOM dependencies)"]
    Bridge["PlatformBridge (src/platform/PlatformBridge.ts)"]
    Web["webBridge (localStorage + JSON Export/Import)"]
    Tauri["tauriBridge (dynamically loaded in main.tsx)"]
    Rust["Tauri v2 Rust Backend (src-tauri/src/main.rs)"]
    SQLite["SQLite (rusqlite bundled, WAL, VACUUM INTO)"]

    UI --> Hooks
    Hooks --> Engines
    Hooks --> Bridge
    Bridge --> Web
    Bridge --> Tauri
    Tauri --> Rust
    Rust --> SQLite
```

### Key Boundaries
- **Screens & Components ([`src/screens/`](src/screens/), [`src/components/`](src/components/)):** Rendering, touch/keyboard input (single-dart keypad, visit keypad, custom keybindings), no-scroll `100dvh` layouts for active games, and EN/DE localization. Zero direct `@tauri-apps/*` imports.
- **Hooks & Context ([`src/hooks/`](src/hooks/), [`src/context/`](src/context/)):** Game session orchestration, profile CRUD, platform detection (`useIsDesktop`), undo/redo keyboard shortcuts (`useUndoShortcut`), Wake Lock, and auto-save snapshots.
- **Pure Domain Engines ([`src/lib/`](src/lib/)):** Deterministic, isolated TypeScript game rules and stat calculators tested directly with Vitest. No React or DOM imports.
- **Platform Abstraction ([`src/platform/`](src/platform/)):** Single entry point via `getPlatformBridge()` ([`src/platform/index.ts`](src/platform/index.ts)). [`src/platform/runtime.ts`](src/platform/runtime.ts) provides an import-free `isTauriRuntime()` check, and [`src/main.tsx`](src/main.tsx) dynamically imports [`src/platform/tauriBridge.ts`](src/platform/tauriBridge.ts) only when running inside Tauri so the Web/PWA bundle stays lean.

---

## 3. Repository Structure (`v0.6.5`)

```text
dart-scorer/
├── .github/
│   ├── pull_request_template.md        # PR checklist with mandatory docs review gate
│   ├── release.yml                     # GitHub categorized release notes configuration
│   └── workflows/
│       ├── ci.yml                      # Push/PR CI (Vitest, builds, Playwright, Rust/SQLite)
│       └── release.yml                 # Tag-triggered (v*) Windows release, signing & notes
├── e2e/                                # Playwright E2E smoke tests (4 specs, Web/PWA)
├── public/                             # PWA manifest icons (192px, 512px, maskable, SVG)
├── scripts/
│   ├── sync-github-roadmap.ps1         # Helper script to sync roadmap items with GitHub
│   └── sync-version.mjs                # SemVer sync across package.json, tauri.conf.json, Cargo.toml
├── src/
│   ├── components/                     # Keypads, scoreboards, charts, heatmap, modals
│   │   └── ui/                         # BaseModal, DartSlotBar, ErrorBoundary, PlayerAvatar, ...
│   ├── context/                        # SettingsContext (theme, audio, language, input mode)
│   ├── hooks/                          # Game, profile, i18n, platform, wake-lock & undo hooks
│   ├── i18n/                           # Synchronized EN / DE dictionaries (default: EN)
│   ├── lib/                            # Pure TS rule engines & helpers
│   │   └── __tests__/                  # 34 Vitest test suites (262 passing tests)
│   ├── platform/                       # PlatformBridge, index, runtime, tauriBridge, webBridge
│   ├── screens/                        # 19 screens (menus, training hub, setup, match, stats, TV)
│   ├── App.tsx                         # Root navigation & active match/tournament orchestration
│   ├── index.css                       # Tailwind v4 tokens, dark/light themes, 100dvh utilities
│   ├── main.tsx                        # Bootstrap, dynamic bridge load, scoreboard route switch
│   └── types.ts                        # Shared TypeScript interfaces
├── src-tauri/
│   ├── capabilities/
│   │   ├── default.json                # Minimal perms for main & scoreboard windows
│   │   └── main-window.json            # Window creation, updater, restart & window-state (main)
│   ├── icons/                          # Desktop & mobile icon assets
│   ├── src/
│   │   ├── main.rs                     # Typed IPC commands & Tauri plugins
│   │   └── storage.rs                  # SQLite WAL manager, limits, backups & restore
│   ├── Cargo.toml                      # Rust dependencies (rusqlite, tauri plugins, ...)
│   └── tauri.conf.json                 # Window config, strict CSP, updater endpoint & pubkey
├── ARCHITECTURE.md                     # This contributor architecture guide
├── ARCHITECTURE_AND_RULES.md           # Binding guardrails, security limits & mandatory checks
├── CODE_OF_CONDUCT.md                  # Contributor Covenant v2.1 (English)
├── README.md                           # Project overview & quickstart
├── ROADMAP.md                          # Milestone roadmap
├── package.json                        # Scripts & dependencies (v0.6.5)
├── playwright.config.ts                # Playwright E2E configuration (1280×800, Web/PWA)
├── vite.config.ts                      # Dual-target Vite config (PWA vs. --mode desktop)
└── vitest.config.ts                    # Isolated Vitest config (excludes e2e/)
```

---

## 4. Domain Engines (`src/lib/`)

| Category | Modules |
| :--- | :--- |
| **Match & Party Modes** | `x01Engine.ts`, `checkout.ts`, `botEngine.ts`, `cricketEngine.ts`, `cricketBotEngine.ts`, `visitHistory.ts`, `aroundTheClockEngine.ts`, `shanghaiEngine.ts`, `killerEngine.ts`, `halveItEngine.ts` |
| **Solo Training** | `checkoutTrainerEngine.ts`, `bobs27Engine.ts`, `jdcChallengeEngine.ts`, `customSegmentEngine.ts` |
| **Tournament & League** | `tournamentEngine.ts`, `leagueEngine.ts`, `competitions.ts`, `playerOrder.ts` |
| **Stats & Export** | `statsEngine.ts`, `dartboardStats.ts`, `dartboardGeometry.ts`, `matchCard.ts`, `matchCardCanvas.ts`, `competitionCard.ts`, `competitionCardCanvas.ts` |
| **Audio, UX & System** | `constants.ts`, `keybindings.ts`, `menuNavigation.ts`, `playerProfileMeta.ts`, `scoreboard.ts`, `sounds.ts`, `storage.ts`, `version.ts`, `visitSummary.ts` |

- **Multi-Step Undo/Redo:** Engines maintain immutable snapshot stacks capped at `MAX_UNDO_HISTORY = 150` ([`src/lib/constants.ts`](src/lib/constants.ts)) alongside `redoStack` arrays, cleared automatically whenever a new action is recorded.
- **Audio Synthesis:** [`src/lib/sounds.ts`](src/lib/sounds.ts) generates low-latency feedback (`click`, `hit`, `bust`, `win`) using the native Web Audio API with no external copyrighted audio assets.
- **Localization:** [`src/i18n/en.ts`](src/i18n/en.ts) and [`src/i18n/de.ts`](src/i18n/de.ts) are kept in parity via [`src/lib/__tests__/i18n.test.ts`](src/lib/__tests__/i18n.test.ts).

---

## 5. Persistence: SQLite (Desktop) vs. `localStorage` (Web/PWA)

| Concern | Desktop (`tauriBridge` → Rust) | Web / PWA (`webBridge`) |
| :--- | :--- | :--- |
| **Storage Engine** | Bundled SQLite (`rusqlite`) in `WAL` mode | Browser `localStorage` |
| **Default Location** | `Documents/DartScorerPro/dart-scorer.db` (relocatable via `storage-location.json` using `VACUUM INTO`) | Browser origin storage |
| **Match History Limit** | SQLite table queried with `limit` (default `100`) | Capped at `MAX_WEB_MATCHES = 500` |
| **Backups & Restore** | Daily rolling backups in `backups/` (`MAX_BACKUPS = 10`), manual backup & restore with `pre-restore` snapshot | Manual JSON backup export/import |
| **Validation** | Shared TS sanitizers in [`src/lib/storage.ts`](src/lib/storage.ts) **plus** strict Rust limits & path checks in [`src-tauri/src/storage.rs`](src-tauri/src/storage.rs) | Shared TS sanitizers in [`src/lib/storage.ts`](src/lib/storage.ts) |
| **Image Export** | Native Windows Save As dialog via `save_png_file` (`PlatformBridge.savePngImage`) with path toast | Browser Blob download link (`URL.createObjectURL`) |

---

## 6. Second-Monitor TV Scoreboard Synchronization

On Desktop, users can open a dedicated secondary window (`label: "scoreboard"`, URL `/?view=scoreboard`) that renders [`src/screens/ScoreboardScreen.tsx`](src/screens/ScoreboardScreen.tsx) directly from [`src/main.tsx`](src/main.tsx).

```mermaid
sequenceDiagram
    participant Main as Main Window (App / Match Screen)
    participant Bridge as tauriBridge (PlatformBridge)
    participant TV as Scoreboard Window (/?view=scoreboard)

    Main->>Bridge: openScoreboardWindow()
    Bridge->>TV: new WebviewWindow('scoreboard', '/?view=scoreboard')
    TV->>Bridge: subscribeGameState(cb)
    TV-->>Bridge: emit('dart-scorer:scoreboard-ready')
    Bridge-->>TV: emit('dart-scorer:scoreboard-state', lastEmittedState)
    Note over Main,TV: On every throw, undo/redo, or screen change
    Main->>Bridge: emitGameState(payload)
    Bridge-->>TV: emit('dart-scorer:scoreboard-state', payload)
    TV->>TV: validateScoreboardState(event.payload)
```

On Web/PWA, `webBridge.supportsScoreboard` is `false` and all scoreboard methods safely no-op.

---

## 7. Security Boundaries (Tauri v2)

- **Capabilities:** Split across [`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json) (`main`, `scoreboard`) and [`src-tauri/capabilities/main-window.json`](src-tauri/capabilities/main-window.json) (`main` only). No frontend `fs`, `http`, `shell`, or `dialog` permissions are granted.
- **Content Security Policy:** Defined in [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) with strict `script-src 'self'`; `connect-src` allows only `'self'`, `ipc:`, `http://ipc.localhost`, `https://github.com`, and `https://objects.githubusercontent.com` (for the updater).
- **Updater & Window State:** Signed updates via `tauri-plugin-updater` + `tauri-plugin-process` pointing at `latest.json` in GitHub Releases; window geometry persisted via `tauri-plugin-window-state`.

---

## 8. Build, Verification & Release Pipeline

### Local Commands
```bash
npm run typecheck      # Strict TypeScript check (tsc --noEmit)
npm test               # Run all 34 Vitest suites (262 unit tests)
npm run build          # Build Web & offline PWA bundle into dist/
npm run build:desktop  # Build desktop frontend without Service Worker
npm run desktop:dev    # Start native Tauri v2 desktop app in dev mode
npm run desktop:build  # Build native Tauri v2 installer
cargo test --manifest-path src-tauri/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

### CI Pipeline ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))
- Triggered on `push` to `main` / `feat/**` and on `pull_request` to `main` with `concurrency` (`cancel-in-progress: true`).
- **`frontend-and-e2e` (`ubuntu-latest`):** Runs `npm ci`, `npm run typecheck`, `npm test`, `npm run build:desktop`, `npm run build`, installs Playwright Chromium, executes `npm run test:e2e`, and uploads `playwright-report/` on failure.
- **`rust-and-sqlite` (`windows-latest`):** Runs `cargo check` and `cargo test` for `src-tauri/Cargo.toml` (including SQLite integrity and migration tests).

### Release Pipeline ([`.github/workflows/release.yml`](.github/workflows/release.yml))
1. Triggered on pushing a Git tag matching `v*`.
2. Runs on `windows-latest` with Node.js `22` and Rust `stable` (with `swatinem/rust-cache`).
3. Installs dependencies via `npm ci`, then runs `npm run typecheck` and `npm test`.
4. Invokes `tauri-apps/tauri-action@v0` using `TAURI_SIGNING_PRIVATE_KEY` to build, sign, and publish the Windows release and updater artifacts (`latest.json`).
5. Generates categorized release notes via `gh api .../releases/generate-notes` (using [`.github/release.yml`](.github/release.yml)) and updates the published release with `gh release edit`.

---

## 9. Revision History

| Version | Date | Change |
| :--- | :--- | :--- |
| `v0.6.5` | 2026-12-22 | Release `v0.6.5`: Restructured 5-tile pyramid/brick Main Menu (`3+2` layout) & dedicated `TrainingMenu` screen (19 screens total), fluid WQHD (`w-[92vw] max-w-[1440px]`) configuration scaling with plain-text mode/rule labels (`Around the Clock`, `Shanghai`, `Killer`, `Halve-It`, `Double-Out`, `Straight-Out`, `Master-Out`, `Straight-In`, `Double-In`), color-coded 3-zone player profile cards (`PLAYER_CARD_ACCENT_PALETTE`), in-match scoreboard polish (outer margins, enlarged waiting opponent cards, prominent `Last Turn` totals, bold Checkout Route Dart Pills), and updated test metrics (34 Vitest suites / 262 unit tests, 4 Playwright E2E specs, 10 Rust tests). |
| `v0.6.0` | 2026-12-21 | Release `v0.6.0`: Pro K.O. tournaments (X01/Cricket, 2v2, Sets & Legs, custom final distance, seeding, 3rd place match, podium), extended leagues (3–16 players, double round-robin, Circle-Method byes, H2H tiebreaker chain), SQLite `competitions` table (`v4` migration) & archive/resume via `PlatformBridge`, TV scoreboard Broadcast & „Next Up“ mode, offline `1600×900` Canvas PNG export + native `save_png_file`, SemVer sync script (`scripts/sync-version.mjs`), and updated test metrics (29 Vitest suites / 240 unit tests, 10 Rust tests, 4 Playwright E2E specs). |
| `v0.5.0` | 2026-12-21 | Updated to `v0.5.0`: added X01 Handicap (`101–1001`), 2v2 Teams mode for X01 & Cricket (`A1 → B1 → A2 → B2`), Visit History & 1-round correction (`visitHistory.ts`), Interactive SVG Dartboard input mode (`dartboardGeometry.ts`, `InteractiveDartboard.tsx`), and updated test metrics (26 Vitest suites / 213 unit tests, 4 Playwright E2E specs). |
| `v0.4.0` | 2026-12-21 | Updated to `v0.4.0`: added Playwright E2E suite (`e2e/`), SQLite integrity/migration verification, `.github/workflows/ci.yml`, `.github/release.yml`, and automated release notes step in `.github/workflows/release.yml`. |
| `v0.3.0` | 2026-12-21 | Expanded contributor architecture guide with data flow, SQLite vs. `localStorage` comparison, TV scoreboard sequence diagram, capability split, and release pipeline details; cross-linked `ARCHITECTURE_AND_RULES.md`, `CODE_OF_CONDUCT.md`, and `ROADMAP.md`. |
| `v0.3.0` | 2026-12-20 | Initial `ARCHITECTURE.md` aligned to `v0.3.0`. |
