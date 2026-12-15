[![Language: English](https://img.shields.io/badge/Language-English-blue.svg)](README.md) [![Sprache: Deutsch](https://img.shields.io/badge/Sprache-Deutsch-lightgrey.svg)](README.de.md) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square)

# 🎯 Dart Scorer Pro

A high-contrast, offline-first **X01 & Cricket Dart Scorer** built for desktop browsers and Android devices. Designed around real dartboard ergonomics—combining a zero-scroll tournament scoreboard layout, full desktop keyboard support, thumb-friendly mobile keypads, and persistent local statistics.

---

## ✨ Key Features

### 🎮 Game Modes & Rules
- **X01 (`101` – `701`):**
  - **Match Formats:** Single Leg, Best of 3, Best of 5, and Best of 7 with automatic starter rotation.
  - **In / Out Rules:** Straight-In or Double-In; Straight-Out, Double-Out, or Master-Out.
  - **Smart Checkout Solver:** Dynamic 1-to-3-dart finish suggestions (`2–170`) adapted to remaining darts and selected Out-mode.
- **Cricket:**
  - **Variants:** Standard Cricket and Cut-Throat Cricket (`20`–`15` + `Bull`).
  - **Live Metrics:** Real-time marks visualization, Marks Per Round (MPR), and point tracking.
- **Solo Training Bot:** Practice against an AI opponent with configurable target averages (`Ø 25` – `Ø 110`) and realistic dart-by-dart checkout targeting.

### ⌨️ Dual Input & Ergonomics
- **Single-Dart Keypad:** Fast segment entry (`Single`, `Double`, `Triple`, `Bull`, `Miss`) with automatic Triple-Bull lock.
- **3-Dart Visit Input (`0–180`):** Quick total-score entry with validation against mathematically impossible scores (`163, 166, 169, 172, 173, 175, 176, 178, 179`) and mathematically validated checkout dart selection (`1D` / `2D` / `3D`).
- **Multi-Step Undo:** Snapshot-based Undo that reliably reverts turns, busts, and even leg transitions—recalculating averages and stats cleanly.
- **Desktop Keyboard Shortcuts:**
  - `0–9`: Enter score digits (Visit mode)
  - `Enter`: Confirm turn / visit
  - `Backspace` / `Esc`: Delete last digit or clear input (Visit mode)
  - `Ctrl + Z`: Undo last action
  - `D` / `T` / `B` / `M`: Multipliers, Bull, and Miss (Single-dart mode)

### 📊 Statistics, Themes & Offline PWA
- **Persistent Player Profiles:** Local storage (`localStorage`) tracking 3-Dart Averages, Checkout percentages, Best Visits, Highest Checkouts, `100+` / `140+` / `180s`, and historical trend charts.
- **JSON Backup & Restore:** Full export and import of player profiles and settings—no cloud account required.
- **Tournament UI Themes:** Matte Anthracite Dark Mode (`#0F1115`) and high-contrast Sisal Light Mode (`#EBE7DE` / `#F4F1EA`) with `tabular-nums` typography so numbers never jump during updates.
- **Offline-Ready PWA & Wake Lock:** Installable on Android and Desktop via `vite-plugin-pwa` with full offline caching and Screen Wake Lock support to prevent the screen from sleeping mid-match.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | React 19 + TypeScript (Strict Mode) |
| **Build Tool** | Vite 6 |
| **Styling** | Tailwind CSS v4 (Custom Matte Tournament Theme) |
| **PWA & Offline** | `vite-plugin-pwa` (Workbox) + Screen Wake Lock API |
| **Testing** | Vitest (Pure TypeScript Game Engine Unit Tests) |
| **Persistence** | Browser `localStorage` + JSON Export/Import |

---

## 🚀 Getting Started

### Prerequisites
- **Node.js** `>= 20.x` and **npm**

### Local Development
```bash
git clone https://github.com/ChaotGamer13/dart-scorer.git
cd dart-scorer
npm install
npm run dev
```

### Verification & Production Build
```bash
npm run typecheck   # Strict TypeScript check
npm test            # Run game engine unit tests
npm run build       # Build production & offline PWA bundle into dist/
```

---

## 📱 Installing on Android (PWA)

1. Open the hosted app URL in **Google Chrome** (or Edge/Brave) on your Android smartphone or tablet.
2. Tap the **⋮ menu** in the top-right corner and select **"Add to Home screen"** / **"Install app"**.
3. Launch **Dart Scorer Pro** from your home screen—it runs in standalone full-screen mode, keeps the screen awake during matches, and works completely offline.

---

## 📁 Project Structure

```text
dart-scorer/
├── public/                  # Web manifest icons (192x192, 512x512, maskable, svg)
├── src/
│   ├── components/          # Keypads (Single & Visit), PlayerCards, Scoreboards, Charts
│   ├── context/             # Theme, sound, and input mode settings
│   ├── hooks/               # Game state hooks & Screen Wake Lock API integration
│   ├── lib/                 # Pure TypeScript engines (x01, cricket, bot, checkout, storage)
│   │   └── __tests__/       # Vitest unit tests for rule & engine verification
│   └── screens/             # Setup, X01 Game, Cricket Game, Profiles, Stats, Settings
├── index.html
├── package.json
└── vite.config.ts
```

---

## 📖 Background & Development Log

This application consolidates a self-developed **C++/Qt** desktop dart counter with a modern **React/TypeScript** web architecture. The full architectural breakdown and development reflections are documented in [**ai-engineering-log — Case Study #02**](https://github.com/ChaotGamer13/ai-engineering-log).

---

## 📜 License

MIT License.
