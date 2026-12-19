[![Language: English](https://img.shields.io/badge/Language-English-lightgrey.svg)](README.md) [![Sprache: Deutsch](https://img.shields.io/badge/Sprache-Deutsch-blue.svg)](README.de.md) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![Tauri](https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white) ![SQLite](https://img.shields.io/badge/SQLite-Local_First-003B57?style=flat-square&logo=sqlite&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square)

# 🎯 Dart Scorer Pro

Ein kontrastreicher, offline-fähiger **X01- & Cricket-Dart-Scorer** als **native Desktop-Anwendung (Tauri v2 + SQLite)** sowie als **Web-/Android-PWA**. Entwickelt für echte Ergonomie am Dartboard – mit tastaturoptimiertem Desktop-Terminal (`F11`-Vollbild, `1–4`-Menü, Einzeldart-Tastatureingabe), daumenfreundlichen Mobile-Keypads und dauerhaften lokalen Statistiken.

---

## ✨ Hauptfunktionen

### 🎮 Spielmodi & Regeln
- **X01 (`101` – `701`):**
  - **Match-Formate:** Single Leg, Best of 3, Best of 5 und Best of 7 mit automatischer Startspieler-Rotation.
  - **In- / Out-Regeln:** Straight-In oder Double-In; Straight-Out, Double-Out oder Master-Out.
  - **Smarter Checkout-Solver:** Modus-spezifische 1-bis-3-Dart-Finish-Vorschläge (`2–180`) inkl. Double-In-Unterstützung (Straight: Singles zuerst, Master: Doubles vor Triples).
- **Cricket:**
  - **Varianten:** Standard-Cricket und Cut-Throat-Cricket (`20`–`15` + `Bull`).
  - **Live-Metriken & Langzeit-Stats:** Echtzeit-Markierungen, MPR (ohne tote Treffer auf geschlossene Felder), Spiele/Siege getrennt nach Standard & Cut-Throat.
- **Solo-Trainings-Bot:** Training gegen einen KI-Gegner mit einstellbarem Ziel-Average (`Ø 25` – `Ø 110`), Double-In-Logik, sicheren Setup-Zielen und realistischen Bust-Events.

### ⌨️ Duale Eingabe & Tastatur-First Desktop-UX
- **Einzeldart-Keypad:** Segment-Eingabe (`Single`, `Double`, `Triple`, `Bull`, `Miss`) mit Triple-Bull-Sperre – **komplett per Tastatur bedienbar** (`S`/`D`/`T` + `0–9` + `Enter`, z. B. `T` `2` `0` `Enter` → `T20`).
- **3-Dart-Aufnahme (`0–180`):** Schnelle Gesamtpunkt-Eingabe inkl. Prüfung mathematisch unmöglicher Scores (auch bei Double-In) und direkter Checkout-Dart-Wahl (`1`/`2`/`3` oder Klick).
- **Mehrstufiges Undo:** Snapshot-basiertes Undo über Züge, Busts und Leg-Übergänge hinweg inkl. Neuberechnung aller Statistiken.
- **Desktop-Tastaturkürzel:**
  - `1–4`: Hauptmenü direkt öffnen · `Enter`: Laufendes Match fortsetzen
  - `F11`: Echtes Vollbild umschalten · `Esc`: Zurück / Dialog schließen
  - `S` / `D` / `T` / `B` / `M`: Multiplikatoren, Bull und Miss (Einzeldart-Modus)
  - `0–9` + `Enter`: Segmentnummer (Einzeldart) bzw. Gesamtaufnahme (`0–180`)
  - `Strg + Z`: Letzte Aktion rückgängig machen

### 💾 SQLite-Speicher, Backups & Ausfallsicherheit (Desktop)
- **Local-First in `Dokumente\DartScorerPro\`:** Alle Profile, Einstellungen und Matches liegen in einer gebündelten **SQLite-Datenbank (`dart-scorer.db`)** im `WAL`-Modus – kein Cloud-Zwang, überlebt App-Updates & Deinstallationen.
- **Anpassbarer Speicherordner:** In den Einstellungen frei wählbar (z. B. OneDrive-/Dropbox-Ordner oder eigenes Laufwerk) inkl. sicherer `VACUUM INTO`-Kopie.
- **Automatische Roll-Backups & Restore:** Tägliches automatisches Backup (letzte `10` werden behalten) + direkte 1-Klick-Wiederherstellung in der App (inkl. Sicherheits-Snapshot vor dem Restore).
- **Auto-Save & Match-Resume:** Laufende Matches werden nach jedem Zug automatisch gesichert und können nach einem Neustart fortgesetzt werden.
- **Match-Historie:** Gespeicherte X01- und Cricket-Matches pro Spieler mit Filter (`Alle` / `X01` / `Cricket`).
- **Web-Import:** Bestehende JSON-Backups aus der Web-/PWA-Version können direkt migriert werden.

### 🎨 Audio, Themes & Web/PWA
- **Web-Audio-Synthesizer:** Latenzfreie, polyphone Klick- und Spiel-Effekte (`click`, `hit`, `bust`, `win`) – bewusst ohne Ansager-Sprachausgabe.
- **Turnier-UI-Themes:** Mattes Anthrazit-Dark-Theme (`#0F1115`) und kontrastreiches Sisal-Light-Theme (`#EBE7DE` / `#F4F1EA`) mit `tabular-nums`, dezenten UI-Animationen und Focus-Trap in Modals.
- **Web-/Android-PWA:** Dual-Target-Build mit `vite-plugin-pwa`, Screen Wake Lock API und `localStorage`-Adapter (`webBridge`).

---

## 🛠️ Technologie-Stack

| Schicht | Technologie |
| :--- | :--- |
| **Frontend** | React 19 + TypeScript (Strict Mode) + Tailwind CSS v4 |
| **Desktop-Shell** | **Tauri v2** (Rust, minimale Capabilities, strikte CSP) |
| **Datenbank (Desktop)** | **SQLite** via `rusqlite` (bundled, WAL, `VACUUM INTO` Backups) |
| **Build-Tool** | Vite 6 (Dual-Target: Web/PWA & `--mode desktop`) |
| **Audio** | Native Web Audio API (Synthesizer) |
| **Testing** | Vitest (3 Testdateien, 30 Unit-Tests) |
| **Persistenz (Web)** | Browser `localStorage` + JSON Export/Import |

---

## 🚀 Schnellstart

### Voraussetzungen
- **Node.js** `>= 20.x` und **npm**
- Für Desktop-Builds zusätzlich: **Rust / Cargo** (sowie WebView2 auf Windows)

### Lokale Entwicklung
```bash
git clone https://github.com/ChaotGamer13/dart-scorer.git
cd dart-scorer
npm install

npm run dev            # Web-/PWA-Entwicklungsserver (http://127.0.0.1:3000)
npm run desktop:dev    # Native Tauri-v2-Desktop-App im Dev-Modus starten
```

### Prüfung & Production-Builds
```bash
npm run typecheck      # Strikter TypeScript-Check
npm test               # Unit-Tests ausführen (Vitest)
npm run build          # Web- & Offline-PWA-Bundle in dist/ bauen
npm run build:desktop  # Desktop-Frontend ohne Service Worker bauen
npm run desktop:build  # Nativen Desktop-Installer (.msi / .exe) erstellen
```

---

## 📁 Projektstruktur

```text
dart-scorer/
├── public/                  # Web-Manifest-Icons (192x192, 512x512, maskable, svg)
├── src/
│   ├── components/          # Keypads (Single & Visit), Scoreboards, Modals, Charts
│   │   └── ui/              # ErrorBoundary, BaseModal, ScreenHeader, ToggleSwitch, DartSlotBar
│   ├── context/             # SettingsContext (Theme, Audio, Eingabe, Skalierung)
│   ├── hooks/               # useProfiles, useX01Game, useCricketGame, usePlatform, useUndoShortcut, useWakeLock
│   ├── lib/                 # Reine TS-Engines (x01, cricket, bot, checkout, stats, storage, sounds)
│   │   └── __tests__/       # Vitest-Unit-Tests
│   ├── platform/            # PlatformBridge, tauriBridge (Desktop/SQLite), webBridge (Web/PWA)
│   └── screens/             # Welcome, MainMenu, Setup, X01, Cricket, Profile, Statistiken, Einstellungen
├── src-tauri/
│   ├── capabilities/        # Minimale Tauri-v2-Berechtigungen
│   ├── icons/               # Generierte Desktop-App-Icons (.ico, .icns, PNG)
│   ├── src/
│   │   ├── main.rs          # Typsichere IPC-Commands
│   │   └── storage.rs       # SQLite-Manager, Migrationen, Auto-Backups & Restore
│   └── tauri.conf.json      # Fenster-Konfiguration, strikte CSP & Bundle-Settings
├── package.json
└── vite.config.ts
```

---

## 📖 Hintergrund & Entwicklungsbericht

Diese Anwendung konsolidiert einen selbstentwickelten **C++/Qt**-Desktop-Dart-Counter mit einer modernen **React/TypeScript**- und **Tauri-v2**-Architektur. Die vollständige Architektur-Analyse und Reflexion sind im [**ai-engineering-log — Case Study #02**](https://github.com/ChaotGamer13/ai-engineering-log) dokumentiert.

---

## 📜 Lizenz

MIT License.
