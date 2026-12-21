[![CI](https://github.com/ChaotGamer13/dart-scorer/actions/workflows/ci.yml/badge.svg)](https://github.com/ChaotGamer13/dart-scorer/actions/workflows/ci.yml) ![Version](https://img.shields.io/badge/Version-0.6.5-1F8A4C?style=flat-square) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-WAL_Local_First-003B57?style=flat-square&logo=sqlite&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square) ![Tests](https://img.shields.io/badge/Tests-262_unit_+_4_E2E-1F8A4C?style=flat-square)

# Dart Scorer Pro

A high-contrast, offline-first **Dart Scorer & Training Terminal** shipped from a single codebase as a **native desktop application (Tauri v2 + SQLite)** and as a **Web / Android PWA**. Built for real dartboard ergonomics — combining a keyboard-first desktop terminal (`100dvh` no-scroll layout, `F11` fullscreen, customizable keybindings & USB numpad preset), a dedicated **second-monitor TV scoreboard**, thumb-friendly mobile keypads, tournaments & leagues, PNG match cards, and persistent local statistics.

---

## Dual-Target Architecture

Dart Scorer Pro serves two runtime targets from one **React 19 + TypeScript (Strict) + Tailwind CSS v4 + Vite 6** codebase:

- **Desktop App (Tauri v2 + Rust + SQLite):** Native app with bundled SQLite (`WAL` mode), rolling backups (`MAX_BACKUPS = 10`, `VACUUM INTO` relocation, `pre-restore` snapshots), persistent window geometry (`tauri-plugin-window-state`), a second-monitor TV scoreboard window (`/?view=scoreboard`), and signed auto-updates (`tauri-plugin-updater` + `tauri-plugin-process`).
- **Web / Android PWA:** Offline-ready Progressive Web App (`vite-plugin-pwa`) using `localStorage` via `webBridge` (`MAX_WEB_MATCHES = 500`) and the Screen Wake Lock API — completely free of Tauri runtime code.

All platform interactions go through `PlatformBridge` ([`src/platform/PlatformBridge.ts`](src/platform/PlatformBridge.ts)). UI components never import `@tauri-apps/*` directly. See [`ARCHITECTURE.md`](ARCHITECTURE.md) for the full system diagram and data flow, and [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) for binding engineering and security rules.

---

## Key Features (`v0.6.5`)

### Navigation & Ergonomic UX (`v0.6.5`)
- **Pyramid Main Menu (`3+2` Brick Layout) & Dedicated `Training` Submenu:** 5 streamlined main-menu tiles (`Start Match`, `K.O. Bracket`, `Training`, `Profiles & Stats`, `Settings & Storage`) with keyboard shortcuts `1–5`, plus a dedicated `TrainingMenu` screen bundling all 5 solo training modes (`Bot Training`, `Checkout Trainer`, `Bob's 27`, `JDC Challenge`, `Custom Segment`) with `← Menu` and `Esc` back-navigation.
- **Fluid WQHD Configuration Scaling (`100dvh`):** Responsive `w-[92vw] max-w-[1440px]` containers (`.setup-shell`), `clamp()` typography, stronger Dark/Light mode contrast cards (`.setup-card`), and unambiguous plain-text labels (`Around the Clock`, `Shanghai`, `Killer`, `Halve-It`, `Double-Out`, `Straight-Out`, `Master-Out`, `Straight-In`, `Double-In`).
- **Color-Coded Player Profile Cards:** Deterministic 8-color accent palette (`PLAYER_CARD_ACCENT_PALETTE`), colored top accent bar & avatar/initials ring, three-zone layout (header with match/win pill, 3-box KPI grid for `3-Dart Avg` / `Checkout %` / `180s`, footer actions), and internal grid scroll inside `100dvh`.
- **In-Match Scoreboard Polish:** Uniform outer breathing room (`p-3 lg:p-4 gap-3 lg:gap-4`) across all active match screens, compact recent-visits strip giving vertical priority to larger waiting-opponent cards, prominent `Last Turn` 3-dart totals (`85`, `180`, `BUST`), and bold high-contrast Checkout Route Dart Pills.

### Match & Party Modes
- **X01 (`101` – `701`):**
  - Single Leg, Best of 3/5/7, plus **Sets & Legs** play with automatic starter rotation.
  - **Custom Starting Scores / Handicap (`101–1001`):** Optional per-player or per-team starting scores with quick step buttons (`-100`, `-50`, `+50`, `+100`), strict validation, individual leg/set resets, TV scoreboard badges, and PNG match-card badges.
  - **2v2 Teams / Doubles Mode:** Strict PDC alternating throw rotation (`A1 → B1 → A2 → B2`), shared team score/legs/sets, separate individual averages & First-9 stats, full Bot support, and synced TV scoreboard / PNG match cards.
  - Straight-In or Double-In; Straight-Out, Double-Out, or Master-Out.
  - Mode-aware 1-to-3-dart **Checkout Solver** (`2–180`) with Double-In support.
  - **X01 Training Bot** with configurable target average, Double-In logic, setup leaves, and explicit bust events.
- **Cricket:** Standard and Cut-Throat (`20`–`15` + `Bull`), accurate MPR (ignoring dead marks), **2v2 Teams / Doubles Mode** (shared marks & team points, no Cut-Throat double-charging, individual MPR), plus a **Cricket Training Bot**.
- **Around the Clock:** `All`, `Singles`, `Doubles`, `Triples`, and optional Fast-Track mode.
- **Shanghai:** `1–7 (Classic)` and `15–20 (High)` with instant Shanghai win detection.
- **Killer:** `3–6` players, configurable lives (`3` / `5`), random or manual unique target numbers.
- **Halve-It:** Fixed target progression (`20 → 16 → D → 14 → T → 12 → BULL`).

### Solo Training Modes
- **Checkout Trainer:** Configurable score ranges, `3` or `6` darts, Double/Master-Out, hint toggle, streak & quote tracking.
- **Bob's 27:** Classic `D1–D20 + Bull` progression with quick-select or single-dart keypad mode and optional continue-below-zero toggle.
- **JDC Challenge:** Full 3-phase JDC routine (Shanghai, Doubles, Shanghai) with grading and run history chart.
- **Custom Segment Practice:** Repeat any `S1–S20`, `D1–D20`, `T1–T20`, `25`, or `DBull` with preset or custom dart limits, optional neighbor-single partial-hit tracking, live segment distribution bar, and per-target personal bests.

### Tournament & League System
- **Pro Knockout Tournament (`4`–`16` players or `2v2` teams):** Supports **X01** (`301/501/701`, Straight/Double/Master-Out, **Sets & Legs**) and **Cricket** (`Standard`/`Cut-Throat`), optional **Custom Final / 3rd-Place Distance**, three seeding modes (**Shuffle**, **Manual**, **Auto-Seed by Average** with recursive classic bracket folding & top-seed byes), optional **3rd Place Match**, Gold/Silver/Bronze **Podium**, and live TV scoreboard broadcast integration.
- **Extended Round-Robin League (`3`–`16` players):** Circle-Method scheduling with **First Leg Only** vs. **Home & Away** (swapped throw order), automatic **Byes** on odd counts (exact 1× per player per leg, zero impact on standings), **X01 (incl. Sets & Legs)** & **Cricket**, 2-point win scoring (no draws), and strict deterministic **H2H tiebreaker chain** (`Points → Set Diff → Leg Diff → Legs Won → H2H Mini-Table → League Avg/MPR → Name`).
- **Competition Resume & Archive (`PlatformBridge`):** Every tournament and league auto-saves at start and after every match result (Desktop SQLite `competitions` table via schema `v4` migration; Web/PWA `localStorage`). Users can resume running competitions or inspect archived brackets/standings in read-only mode.
- **Offline 16:9 Broadcast PNG Export:** `1600×900` HTML5 Canvas PNG exporter for tournament brackets and league standings (two-column layout for `11–16` players), plus native Windows Save As dialog via `PlatformBridge.savePngImage` (also used by Match Cards) and clipboard copy.

### Controls, TV Scoreboard & UX
- **Triple Input Modes:**
  - Single-dart keypad (`Single`, `Double`, `Triple`, `Bull`, `Miss` with Triple-Bull lock).
  - Fast 3-dart visit total keypad (`0–180`) with impossible-score validation.
  - **Interactive SVG Dartboard (`board`):** Exact polar hit-testing (`dartboardGeometry.ts`), live segment highlight, numbered pins for the current 3-dart visit, and a **Touch/Pen Zoom Loupe** (2.4× magnified offset crosshair with live label).
- **Visit History & 1-Round Safe Correction:** Interactive history drawer for X01 & Cricket (incl. 2v2 teams) showing the current leg's visits, Undo/Redo counts, time-travel jump, and inline visit correction with full re-simulation (strictly locked to max 1 complete round in the active leg).
- **Multi-Step Undo / Redo:** Snapshot-based Undo & Redo (`MAX_UNDO_HISTORY = 150`) reverting throws, busts, and round/leg transitions cleanly.
- **Customizable Keyboard Shortcuts:** Rebindable actions (`single`, `double`, `triple`, `bull`, `miss`, `undo`, `redo`) with a built-in **USB Numpad Preset** (`+` Double, `*` Triple, `-` Undo). Default keys: `S`/`D`/`T`/`B`/`M`, `0–9` + `Enter`, `Ctrl+Z` (Undo), `Ctrl+Y` (Redo), `F11` (Fullscreen), `Esc` (Back / close modal).
- **Second-Monitor TV Scoreboard (Desktop):** Dedicated live window (`/?view=scoreboard`) synchronized via `PlatformBridge` events with runtime payload validation (`validateScoreboardState`). Features an automatic **Broadcast Pause & „Next Up“** overview for tournaments (bracket, seeds, 3rd place match, podium; `SF → 3rd Place → Final`) and leagues (next matchday fixture skipping byes; two-column table for `9–16` players).
- **PNG Match Card & Broadcast Export:** Shareable canvas-rendered match cards (`matchCard.ts` / `matchCardCanvas.ts`) and `1600×900` tournament/league broadcast cards (`competitionCard.ts` / `competitionCardCanvas.ts`) exported via `PlatformBridge.savePngImage` with native desktop save dialogs and path feedback.
- **Player Profiles & Avatars:** Custom nicknames, avatar icons, accent colors, detailed statistics, average charts, double breakdown, and dartboard heatmaps.
- **Bilingual UI (EN / DE) & Themes:** Synchronized English (default) and German translations, Matte Obsidian Dark Mode and high-contrast Sisal Light Mode, `tabular-nums`, and synthesized Web Audio API feedback (no external copyrighted audio files).

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19 + TypeScript (Strict Mode) + Tailwind CSS v4 |
| **Desktop Shell** | **Tauri v2** (Rust, minimal capabilities, strict CSP) |
| **Database (Desktop)** | **SQLite** via `rusqlite` (bundled, `WAL`, `VACUUM INTO` backups) |
| **Build Tool** | Vite 6 (Dual-target: Web/PWA & `--mode desktop`) |
| **Audio** | Native Web Audio API (synthesized tones) |
| **Testing** | Vitest (`34` suites, `262` unit tests) + Playwright E2E (`4` specs) + Rust/SQLite integrity & migration tests (`10` tests) |
| **Persistence (Web)** | Browser `localStorage` + JSON Export/Import |

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20.x` and **npm**
- For desktop builds: **Rust / Cargo** (plus WebView2 on Windows)

### Local Development
```bash
git clone https://github.com/ChaotGamer13/dart-scorer.git
cd dart-scorer
npm install

npm run dev            # Web/PWA dev server (http://127.0.0.1:3000)
npm run desktop:dev    # Launch native Tauri v2 desktop app in dev mode
```

### Verification & Production Builds
```bash
npm run typecheck      # Strict TypeScript check (tsc --noEmit)
npm test               # Run Vitest unit tests (34 suites, 262 tests)
npm run test:e2e       # Run Playwright E2E smoke tests (4 specs, Web/PWA)
npm run build          # Build Web & offline PWA bundle into dist/
npm run build:desktop  # Build desktop frontend without Service Worker
npm run desktop:build  # Build native Tauri v2 desktop installer
npm run version:sync -- 0.6.5  # Synchronize SemVer across manifests
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## Project Structure

```text
dart-scorer/
├── .github/
│   ├── pull_request_template.md    # PR checklist with mandatory docs review gate
│   ├── release.yml                 # Categorized GitHub Release Notes config
│   └── workflows/
│       ├── ci.yml                  # Push/PR CI (Vitest, builds, Playwright, Rust/SQLite)
│       └── release.yml             # Tag-triggered (v*) signed release & auto notes
├── e2e/                            # Playwright E2E smoke tests (4 specs)
├── public/                         # PWA manifest icons
├── src/
│   ├── components/                 # Keypads, scoreboards, charts, heatmap, modals
│   │   └── ui/                     # BaseModal, DartSlotBar, ErrorBoundary, PlayerAvatar, ...
│   ├── context/                    # SettingsContext
│   ├── hooks/                      # Game, profile, i18n, platform, wake-lock & undo hooks
│   ├── i18n/                       # Synchronized EN / DE translations
│   ├── lib/                        # Pure TS engines (match, training, tournament, stats, audio)
│   │   └── __tests__/              # Vitest unit tests (34 suites, 262 tests)
│   ├── platform/                   # PlatformBridge, tauriBridge, webBridge, runtime
│   └── screens/                    # 19 screens (menus, training hub, setup, match, stats, TV)
├── src-tauri/
│   ├── capabilities/               # Minimal Tauri v2 permissions (default & main-window)
│   ├── icons/                      # Desktop & mobile app icons
│   ├── src/
│   │   ├── main.rs                 # Typed IPC commands & plugins
│   │   └── storage.rs              # SQLite WAL manager, limits, backups & restore
│   ├── Cargo.toml                  # Rust dependencies (v0.6.5)
│   └── tauri.conf.json             # Window config, strict CSP & updater config
├── ARCHITECTURE.md                 # System architecture, data flow & contributor guide
├── ARCHITECTURE_AND_RULES.md       # Binding guardrails, security limits & mandatory checks
├── CODE_OF_CONDUCT.md              # Contributor Covenant v2.1 (English)
├── DOCS_REVIEW_CHECKLIST.md        # Recurring release/milestone documentation gate
├── ROADMAP.md                      # Project roadmap
├── package.json                    # Scripts & dependencies (v0.6.5)
├── playwright.config.ts            # Playwright E2E config (Web/PWA, 1280×800)
├── vite.config.ts                  # Dual-target Vite configuration
└── vitest.config.ts                # Isolated Vitest configuration (excludes e2e/)
```

---

## Documentation & Governance

- **[`ARCHITECTURE.md`](ARCHITECTURE.md):** System overview, folder structure, data flow, SQLite vs. `localStorage` persistence, TV scoreboard sync, and CI/release pipeline.
- **[`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md):** Binding architectural invariants, Tauri security boundaries (capabilities & CSP), engine rules, and required checks.
- **[`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md):** Community standards (Contributor Covenant v2.1).
- **[`DOCS_REVIEW_CHECKLIST.md`](DOCS_REVIEW_CHECKLIST.md):** Mandatory documentation review checklist before merging milestones or releases.
- **[`ROADMAP.md`](ROADMAP.md):** Planned features and release milestones.

---

## Origin & AI-Assisted Engineering

This project grew out of a self-developed C++/Qt desktop dart counter consolidated with a React/TypeScript web app into one unified **Tauri v2 + SQLite** architecture. Ongoing development uses Gravity AI deliberately under explicit guardrails ([`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md)), human-directed domain rules and security reviews, and automated verification (`npm run typecheck`, `npm test`, dual-target builds, and Rust/SQLite tests).

---

## License

MIT License — see [`LICENSE`](LICENSE).
