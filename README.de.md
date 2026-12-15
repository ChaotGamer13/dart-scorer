[![Language: English](https://img.shields.io/badge/Language-English-lightgrey.svg)](README.md) [![Sprache: Deutsch](https://img.shields.io/badge/Sprache-Deutsch-blue.svg)](README.de.md) ![React](https://img.shields.io/badge/React-19-149ECA?style=flat-square&logo=react&logoColor=white) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript&logoColor=white) ![PWA](https://img.shields.io/badge/PWA-Offline_Ready-1F8A4C?style=flat-square)

# 🎯 Dart Scorer Pro

Ein kontrastreicher, offline-fähiger **X01- & Cricket-Dart-Scorer** für Desktop-Browser und Android-Geräte. Entwickelt für echte Ergonomie am Dartboard – mit Zero-Scroll-Turnier-Scoreboard, voller Desktop-Tastaturbedienung, daumenfreundlichen Mobile-Keypads und dauerhaften lokalen Statistiken.

---

## ✨ Hauptfunktionen

### 🎮 Spielmodi & Regeln
- **X01 (`101` – `701`):**
  - **Match-Formate:** Single Leg, Best of 3, Best of 5 und Best of 7 mit automatischer Startspieler-Rotation.
  - **In- / Out-Regeln:** Straight-In oder Double-In; Straight-Out, Double-Out oder Master-Out.
  - **Smarter Checkout-Solver:** Dynamische 1-bis-3-Dart-Finish-Vorschläge (`2–170`) passend zu verbleibenden Darts und Out-Modus.
- **Cricket:**
  - **Varianten:** Standard-Cricket und Cut-Throat-Cricket (`20`–`15` + `Bull`).
  - **Live-Metriken:** Echtzeit-Markierungen, Marks Per Round (MPR) und Punkteverfolgung.
- **Solo-Trainings-Bot:** Training gegen einen KI-Gegner mit einstellbarem Ziel-Average (`Ø 25` – `Ø 110`) und realistischer Dart-für-Dart-Checkout-Logik.

### ⌨️ Duale Eingabe & Ergonomie
- **Einzeldart-Keypad:** Schnelle Segment-Eingabe (`Single`, `Double`, `Triple`, `Bull`, `Miss`) mit automatischer Triple-Bull-Sperre.
- **3-Dart-Aufnahme (`0–180`):** Schnelle Gesamtpunkt-Eingabe inkl. Validierung mathematisch unmöglicher Scores (`163, 166, 169, 172, 173, 175, 176, 178, 179`) und mathematisch geprüfter Checkout-Dart-Auswahl (`1D` / `2D` / `3D`).
- **Mehrstufiges Undo:** Snapshot-basiertes Undo, das Züge, Busts und sogar Leg-Übergänge zuverlässig rückgängig macht – inkl. sauberer Neuberechnung aller Averages und Statistiken.
- **Desktop-Tastaturkürzel:**
  - `0–9`: Ziffern eingeben (0–180-Modus)
  - `Enter`: Zug / Aufnahme bestätigen
  - `Backspace` / `Esc`: Letzte Ziffer löschen bzw. Eingabe leeren (0–180-Modus)
  - `Strg + Z`: Letzte Aktion rückgängig machen
  - `D` / `T` / `B` / `M`: Multiplikatoren, Bull und Miss (Einzeldart-Modus)

### 📊 Statistiken, Themes & Offline-PWA
- **Dauerhafte Spielerprofile:** Lokale Speicherung (`localStorage`) für 3-Dart-Average, Checkout-Quote, Best Visit, Best Checkout, `100+` / `140+` / `180er` und Verlaufs-Chart.
- **JSON-Backup & -Restore:** Vollständiger Export und Import von Spielerprofilen und Einstellungen – ganz ohne Cloud-Konto.
- **Turnier-UI-Themes:** Mattes Anthrazit-Dark-Theme (`#0F1115`) und kontrastreiches Sisal-Light-Theme (`#EBE7DE` / `#F4F1EA`) mit `tabular-nums`, damit Zahlen beim Aktualisieren nicht springen.
- **Offline-PWA & Wake Lock:** Installierbar auf Android und Desktop über `vite-plugin-pwa` mit vollständigem Offline-Caching und Screen Wake Lock API gegen Display-Abschaltung im Match.

---

## 🛠️ Technologie-Stack

| Schicht | Technologie |
| :--- | :--- |
| **Framework** | React 19 + TypeScript (Strict Mode) |
| **Build-Tool** | Vite 6 |
| **Styling** | Tailwind CSS v4 (Mattes Turnier-Theme) |
| **PWA & Offline** | `vite-plugin-pwa` (Workbox) + Screen Wake Lock API |
| **Testing** | Vitest (Reine TypeScript-Engine-Unit-Tests) |
| **Persistenz** | Browser `localStorage` + JSON Export/Import |

---

## 🚀 Schnellstart

### Voraussetzungen
- **Node.js** `>= 20.x` und **npm**

### Lokale Entwicklung
```bash
git clone https://github.com/ChaotGamer13/dart-scorer.git
cd dart-scorer
npm install
npm run dev
```

### Prüfung & Production-Build
```bash
npm run typecheck   # Strikter TypeScript-Check
npm test            # Engine-Unit-Tests ausführen
npm run build       # Production- & Offline-PWA-Bundle in dist/ bauen
```

---

## 📱 Installation auf Android (PWA)

1. Öffne die gehostete App-URL in **Google Chrome** (oder Edge/Brave) auf deinem Android-Smartphone oder -Tablet.
2. Tippe oben rechts auf das **⋮-Menü** und wähle **„Zum Startbildschirm hinzufügen“** / **„App installieren“**.
3. Starte **Dart Scorer Pro** vom Homescreen – die App läuft im Standalone-Vollbildmodus, hält das Display während Matches aktiv und funktioniert komplett offline.

---

## 📁 Projektstruktur

```text
dart-scorer/
├── public/                  # Web-Manifest-Icons (192x192, 512x512, maskable, svg)
├── src/
│   ├── components/          # Keypads (Single & Visit), PlayerCards, Scoreboards, Charts
│   ├── context/             # Theme-, Audio- und Eingabe-Einstellungen
│   ├── hooks/               # Game-State-Hooks & Screen Wake Lock API
│   ├── lib/                 # Reine TypeScript-Engines (x01, cricket, bot, checkout, storage)
│   │   └── __tests__/       # Vitest-Unit-Tests für Regeln & Engines
│   └── screens/             # Setup, X01, Cricket, Profile, Statistiken, Einstellungen
├── index.html
├── package.json
└── vite.config.ts
```

---

## 📖 Hintergrund & Entwicklungsbericht

Diese Anwendung konsolidiert einen selbstentwickelten **C++/Qt**-Desktop-Dart-Counter mit einer modernen **React/TypeScript**-Web-Architektur. Die vollständige Architektur-Analyse und Reflexion sind im [**ai-engineering-log — Case Study #02**](https://github.com/ChaotGamer13/ai-engineering-log) dokumentiert.

---

## 📜 Lizenz

MIT License.
