![Version](https://img.shields.io/badge/Version-0.2.3-1F8A4C?style=flat-square) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-Local_First-003B57?style=flat-square&logo=sqlite&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square) ![Tests](https://img.shields.io/badge/Tests-126_passing-1F8A4C?style=flat-square)

# 🎯 Dart Scorer Pro

A high-contrast, offline-first **Dart Scorer & Training Terminal** shipped as a **native desktop application (Tauri v2 + SQLite)** and as a **Web/Android PWA**. Built for real dartboard ergonomics—combining a keyboard-first desktop terminal (`F11` fullscreen, `1–8` menu navigation, single-dart keyboard entry), an optional **second-monitor TV scoreboard**, thumb-friendly mobile keypads, and persistent local statistics.

---

## 📖 Origin & How This Project Is Built (with Gravity AI)

This project did not start as a throwaway prompt or a blank-slate "vibe coding" experiment. It grew out of a **self-developed C++/Qt desktop dart counter** built for real games at the oche, which was later consolidated with a **React/TypeScript** web version into one unified **Tauri v2 + SQLite** architecture.

The overhaul, feature expansion, and ongoing refactoring are developed **with the help of Gravity AI** (Google Antigravity)—used deliberately as an engineering multiplier, not as an autopilot:

- **Explicit Guardrails Instead of Ad-Hoc Prompting:** All architectural invariants live in [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md)—enforcing strict separation between pure game engines and UI, a unified `PlatformBridge` (zero direct Tauri imports in UI components), minimal Tauri v2 capabilities, strict CSP, and Rust-side input/path validation.
- **Human-Directed Architecture & Domain Rules:** Dart rules (PDC bust semantics, Double-In/Master-Out checkout logic, MPR without dead marks, training formats), UX layout at real viewing distance, security boundaries, and release decisions are specified and reviewed directly rather than accepted blindly.
- **AI Where It Actually Adds Leverage:** Gravity AI accelerates implementation of isolated TypeScript rule engines, refactors, responsive desktop/mobile layout polish, synchronized EN/DE translations, and repetitive wiring (TV scoreboard payloads, settings sanitization, version bumps).
- **Verified Code, Not "Looks Good Enough":** Every feature and fix is backed by isolated unit tests (**17 Vitest suites, 126 passing tests** plus Rust/SQLite storage tests), strict TypeScript checking (`npm run typecheck`), and dual-target production builds (`build` + `build:desktop`).

The full architectural breakdown and development reflections are documented in [**ai-engineering-log — Case Study #02**](https://github.com/ChaotGamer13/ai-engineering-log).

---

## ✨ Key Features

### 🎮 Match & Party Modes
- **X01 (`101` – `701`):**
  - **Formats:** Single Leg, Best of 3/5/7, plus **Sets & Legs** play with automatic starter rotation.
  - **In / Out Rules:** Straight-In or Double-In; Straight-Out, Double-Out, or Master-Out.
  - **Smart Checkout Solver:** Mode-aware 1-to-3-dart finish suggestions (`2–180`) with Double-In support.
  - **X01 Training Bot:** Configurable target average (`Ø 25` – `Ø 110`), Double-In logic, safe setup leaves, and explicit bust events.
- **Cricket:** Standard and Cut-Throat (`20`–`15` + `Bull`), accurate MPR (ignoring dead marks), plus a **Cricket Training Bot** (configurable target MPR).
- **Around the Clock:** `All`, `Singles`, `Doubles`, `Triples`, and optional Fast-Track mode.
- **Shanghai:** `1–7 (Classic)` and `15–20 (High)` with instant Shanghai win detection.
- **Killer:** `3–6` players, configurable lives (`3` / `5`), random or manual unique target numbers.
- **Halve-It:** Fixed target progression (`20 → 16 → D → 14 → T → 12 → BULL`).

### 🏋️ Solo Training Modes
- **Checkout Trainer:** Configurable score ranges (`41–80`, `61–120`, Pro, Custom `2–170`), `3` or `6` darts, Double/Master-Out, configurable hint mode, streak & quote tracking.
- **Bob's 27:** Classic `D1–D20 + Bull` progression with `0–3` quick-select or single-dart keypad mode and optional continue-below-zero toggle.
- **JDC Challenge:** Full 3-phase JDC routine (Shanghai, Doubles, Shanghai) with grading and history chart (last 20 runs).
- **Custom Segment Practice:** Repeat any `S1–S20`, `D1–D20`, `T1–T20`, `25`, or `DBull` with preset (`30`/`50`/`100`) or custom (`9–300`) dart limits, optional neighbor-single partial-hit tracking, live segment distribution bar, and per-target personal bests.

### ⌨️ Dual Input, TV Scoreboard & Keyboard-First Desktop UX
- **Single-Dart Keypad:** Segment entry (`Single`, `Double`, `Triple`, `Bull`, `Miss`) with Triple-Bull lock—**fully keyboard-driven** (`S`/`D`/`T` + `0–9` + `Enter`, e.g., `T` `2` `0` `Enter` → `T20`).
- **3-Dart Visit Input (`0–180`):** Fast total-score entry with validation against impossible scores (including Double-In) and direct checkout dart selection.
- **Multi-Step Undo:** Snapshot-based Undo reverting throws, busts, and leg/round transitions cleanly.
- **Second-Monitor TV Scoreboard (Desktop):** Dedicated live window synchronized via `PlatformBridge` for X01, Cricket, ATC, Shanghai, Killer, Halve-It, Checkout Trainer, Bob's 27, JDC Challenge, and Custom Segment Practice.
- **Desktop Keyboard Shortcuts:**
  - `1–8`: Open main menu items directly · `Enter`: Resume active match
  - `F11`: Toggle native fullscreen · `Esc`: Back / close modal
  - `S` / `D` / `T` / `B` / `M`: Multipliers, Bull, and Miss (Single-dart mode)
  - `0–9` + `Enter`: Segment number (Single-dart) or visit total (`0–180`)
  - `Ctrl + Z`: Undo last action

### 💾 SQLite Storage, Backups & Cross-Platform Support
- **Local-First in `Documents/DartScorerPro/`:** Profiles, settings, and matches are stored in a bundled **SQLite database (`dart-scorer.db`)** in `WAL` mode—no cloud required, survives updates and reinstalls.
- **Customizable Storage Directory & Auto-Backups:** Move storage safely (`VACUUM INTO`), automatic rolling daily backups (last `10` retained), and 1-click restore with pre-restore safety snapshots.
- **Auto-Save & Match Resume:** In-progress matches are saved on every turn and survive restarts.
- **Bilingual UI (EN / DE) & Themes:** Full English/German localization, Matte Anthracite Dark Mode and high-contrast Sisal Light Mode, `tabular-nums`, and modal focus trapping.
- **Web/Android PWA:** Dual-target build with `vite-plugin-pwa`, Screen Wake Lock API, and `localStorage` adapter (`webBridge`).
- **Desktop Auto-Updater:** Non-blocking update check on Desktop startup via Tauri v2 updater plugin.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19 + TypeScript (Strict Mode) + Tailwind CSS v4 |
| **Desktop Shell** | **Tauri v2** (Rust, minimal capabilities, strict CSP) |
| **Database (Desktop)** | **SQLite** via `rusqlite` (bundled, WAL, `VACUUM INTO` backups) |
| **Build Tool** | Vite 6 (Dual-target: Web/PWA & `--mode desktop`) |
| **Audio** | Native Web Audio API (Synthesizer) |
| **Testing** | Vitest (`17` test files, `126` unit tests) + Rust/SQLite tests |
| **Persistence (Web)** | Browser `localStorage` + JSON Export/Import |

---

## 🚀 Getting Started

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
npm run typecheck      # Strict TypeScript check
npm test               # Run unit tests (Vitest)
npm run build          # Build Web & offline PWA bundle into dist/
npm run build:desktop  # Build desktop frontend without Service Worker
npm run desktop:build  # Build native desktop installer (.msi / .exe)
```

---

## 📁 Project Structure

```text
dart-scorer/
├── ARCHITECTURE_AND_RULES.md # Binding guardrails (platform split, CSP, engines, tests)
├── public/                   # Web manifest icons (192x192, 512x512, maskable, svg)
├── src/
│   ├── components/           # Keypads (Single & Visit), Scoreboards, Modals, Charts
│   │   └── ui/               # ErrorBoundary, BaseModal, ScreenHeader, ToggleSwitch, DartSlotBar
│   ├── context/              # SettingsContext (Theme, audio, language, input mode, scaling)
│   ├── hooks/                # useProfiles, useX01Game, useCricketGame, useI18n, usePlatform, ...
│   ├── i18n/                 # Synchronized EN / DE translations
│   ├── lib/                  # Pure TS engines (x01, cricket, bots, checkout, training modes, storage)
│   │   └── __tests__/        # Vitest unit tests (17 suites, 126 tests)
│   ├── platform/             # PlatformBridge, tauriBridge (Desktop/SQLite), webBridge (Web/PWA)
│   └── screens/              # MainMenu, Setup, Match & Training screens, Scoreboard, Stats, Settings
├── src-tauri/
│   ├── capabilities/         # Minimal Tauri v2 permissions
│   ├── icons/                # Generated desktop app icons (.ico, .icns, PNG)
│   ├── src/
│   │   ├── main.rs           # Typed IPC commands
│   │   └── storage.rs        # SQLite manager, migrations, auto-backups & restore
│   └── tauri.conf.json       # Window config, strict CSP & bundle settings
├── package.json
└── vite.config.ts
```

---

## 📜 License

MIT License.
