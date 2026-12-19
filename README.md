[![Language: English](https://img.shields.io/badge/Language-English-blue.svg)](README.md) [![Sprache: Deutsch](https://img.shields.io/badge/Sprache-Deutsch-lightgrey.svg)](README.de.md) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-Local_First-003B57?style=flat-square&logo=sqlite&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square)

# 🎯 Dart Scorer Pro

A high-contrast, offline-first **X01 & Cricket Dart Scorer** shipped as a **native desktop application (Tauri v2 + SQLite)** and as a **Web/Android PWA**. Built for real dartboard ergonomics—combining a keyboard-first desktop terminal (`F11` fullscreen, `1–4` menu navigation, single-dart keyboard entry), thumb-friendly mobile keypads, and persistent local statistics.

---

## ✨ Key Features

### 🎮 Game Modes & Rules
- **X01 (`101` – `701`):**
  - **Match Formats:** Single Leg, Best of 3, Best of 5, and Best of 7 with automatic starter rotation.
  - **In / Out Rules:** Straight-In or Double-In; Straight-Out, Double-Out, or Master-Out.
  - **Smart Checkout Solver:** Mode-aware 1-to-3-dart finish suggestions (`2–180`) with Double-In support (Straight: singles first, Master: doubles before triples).
- **Cricket:**
  - **Variants:** Standard Cricket and Cut-Throat Cricket (`20`–`15` + `Bull`).
  - **Live Metrics & Stats:** Real-time marks, accurate MPR (ignoring dead marks on closed targets), and separate Standard vs. Cut-Throat tracking.
- **Solo Training Bot:** AI opponent with configurable target averages (`Ø 25` – `Ø 110`), Double-In logic, safe setup leaves, and explicit bust events.

### ⌨️ Dual Input & Keyboard-First Desktop UX
- **Single-Dart Keypad:** Segment entry (`Single`, `Double`, `Triple`, `Bull`, `Miss`) with Triple-Bull lock—**fully keyboard-driven** (`S`/`D`/`T` + `0–9` + `Enter`, e.g., `T` `2` `0` `Enter` → `T20`).
- **3-Dart Visit Input (`0–180`):** Fast total-score entry with validation against impossible scores (including Double-In) and direct checkout dart selection (`1`/`2`/`3` or click).
- **Multi-Step Undo:** Snapshot-based Undo that reverts turns, busts, and leg transitions cleanly while recalculating all averages and stats.
- **Desktop Keyboard Shortcuts:**
  - `1–4`: Open main menu items directly · `Enter`: Resume active match
  - `F11`: Toggle native fullscreen · `Esc`: Back / close modal
  - `S` / `D` / `T` / `B` / `M`: Multipliers, Bull, and Miss (Single-dart mode)
  - `0–9` + `Enter`: Segment number (Single-dart) or visit total (`0–180`)
  - `Ctrl + Z`: Undo last action

### 💾 SQLite Storage, Backups & Reliability (Desktop)
- **Local-First in `Documents/DartScorerPro/`:** Profiles, settings, and matches are stored in a bundled **SQLite database (`dart-scorer.db`)** using `WAL` mode—no cloud required, survives app updates and reinstalls.
- **Customizable Storage Directory:** Choose any folder in Settings (e.g., OneDrive/Dropbox sync folder or custom drive) with safe `VACUUM INTO` migration.
- **Automatic Rolling Backups & Restore:** Daily automatic backup (last `10` retained) plus 1-click restore from Settings (automatically creates a pre-restore safety snapshot).
- **Auto-Save & Match Resume:** In-progress matches are saved on every turn and can be resumed after restart.
- **Match History:** Saved X01 and Cricket matches per player with filters (`All` / `X01` / `Cricket`).
- **Web Import:** Migrate existing JSON backups from the Web/PWA version directly into SQLite.

### 🎨 Audio, Themes & Web/PWA
- **Web Audio Synthesizer:** Low-latency, polyphonic UI clicks and game SFX (`click`, `hit`, `bust`, `win`)—no announcer voice output.
- **Tournament UI Themes:** Matte Anthracite Dark Mode (`#0F1115`) and high-contrast Sisal Light Mode (`#EBE7DE` / `#F4F1EA`) with `tabular-nums`, subtle animations, and modal focus trapping.
- **Web/Android PWA:** Dual-target build with `vite-plugin-pwa`, Screen Wake Lock API, and `localStorage` adapter (`webBridge`).

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React 19 + TypeScript (Strict Mode) + Tailwind CSS v4 |
| **Desktop Shell** | **Tauri v2** (Rust, minimal capabilities, strict CSP) |
| **Database (Desktop)** | **SQLite** via `rusqlite` (bundled, WAL, `VACUUM INTO` backups) |
| **Build Tool** | Vite 6 (Dual-target: Web/PWA & `--mode desktop`) |
| **Audio** | Native Web Audio API (Synthesizer) |
| **Testing** | Vitest (3 test files, 30 unit tests) |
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
├── public/                  # Web manifest icons (192x192, 512x512, maskable, svg)
├── src/
│   ├── components/          # Keypads (Single & Visit), Scoreboards, Modals, Charts
│   │   └── ui/              # ErrorBoundary, BaseModal, ScreenHeader, ToggleSwitch, DartSlotBar
│   ├── context/             # SettingsContext (Theme, audio, input mode, scaling)
│   ├── hooks/               # useProfiles, useX01Game, useCricketGame, usePlatform, useUndoShortcut, useWakeLock
│   ├── lib/                 # Pure TS engines (x01, cricket, bot, checkout, stats, storage, sounds)
│   │   └── __tests__/       # Vitest unit tests
│   ├── platform/            # PlatformBridge, tauriBridge (Desktop/SQLite), webBridge (Web/PWA)
│   └── screens/             # Welcome, MainMenu, Setup, X01, Cricket, Profiles, Stats, Settings
├── src-tauri/
│   ├── capabilities/        # Minimal Tauri v2 permissions
│   ├── icons/               # Generated desktop app icons (.ico, .icns, PNG)
│   ├── src/
│   │   ├── main.rs          # Typed IPC commands
│   │   └── storage.rs       # SQLite manager, migrations, auto-backups & restore
│   └── tauri.conf.json      # Window config, strict CSP & bundle settings
├── package.json
└── vite.config.ts
```

---

## 📖 Background & Development Log

This application consolidates a self-developed **C++/Qt** desktop dart counter with a modern **React/TypeScript** and **Tauri v2** architecture. The full architectural breakdown and development reflections are documented in [**ai-engineering-log — Case Study #02**](https://github.com/ChaotGamer13/ai-engineering-log).

---

## 📜 License

MIT License.
