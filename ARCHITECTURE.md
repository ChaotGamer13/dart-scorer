# Architektur — Dart Scorer Pro

Lebendes Architektur-Dokument für den aktuellen Projektstand (**`v0.3.0`**).
Die verbindlichen technischen Leitplanken, Sicherheitsgrenzen und Pflicht-Checks stehen in [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md).

> **Pflege-Hinweis:** Dieses Dokument wird bei jedem Milestone/Release gemäß [`ROADMAP.md`](ROADMAP.md) überprüft und aktualisiert.

---

## 1. Überblick & Systemziele

**Dart Scorer Pro** ist ein **Offline-First Dart Scorer & Training Terminal**, das aus einer gemeinsamen React/TypeScript-Codebasis zwei Laufzeitziele bedient:

1. **Desktop-App (Tauri v2 + Rust + SQLite):** Native App mit lokalem SQLite-Speicher (`WAL`-Modus), automatischen Backups, Multi-Monitor-TV-Scoreboard, Fensterstatus-Persistenz und signiertem Auto-Updater.
2. **Web / Android PWA:** Offline-fähige Progressive Web App (`vite-plugin-pwa`) mit `localStorage`-Adapter und Screen Wake Lock API — vollständig frei von Tauri-Laufzeitcode.

---

## 2. Schichtenmodell

```mermaid
flowchart TD
    UI["Screens & Components (React 19, Tailwind v4)"]
    Hooks["Hooks & Context (SettingsContext, useProfiles, useX01Game, ...)"]
    Engines["Pure TS Engines (src/lib/*.ts — keine React/DOM-Abhängigkeiten)"]
    Bridge["PlatformBridge (src/platform/PlatformBridge.ts)"]
    Web["webBridge (localStorage + JSON Backup)"]
    Tauri["tauriBridge (dynamisch geladen)"]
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

### Trennungsprinzipien
- **UI & Screens (`src/screens/`, `src/components/`):** Darstellung, Eingabe-Handling (Single-Dart-Keypad, Visit-Keypad, Tastatur-Shortcuts) und i18n (`src/i18n/en.ts`, `src/i18n/de.ts`).
- **Hooks & Context (`src/hooks/`, `src/context/`):** Zustand, Plattform-Erkennung (`useIsDesktop`), Undo/Redo-Anbindung, Wake Lock und Auto-Save.
- **Reine Engines (`src/lib/`):** Vollständig testbare Spiellogik ohne React-/DOM-Abhängigkeiten.
- **Plattform-Adapter (`src/platform/`):** Einzige Brücke zu Speicher, Dateidialogen, Backup/Restore, Vollbild und TV-Scoreboard-Fenster. `tauriBridge.ts` wird ausschließlich dynamisch in `src/main.tsx` geladen.

---

## 3. Verzeichnisstruktur (Stand `v0.3.0`)

```text
dart-scorer/
├── .github/workflows/release.yml   # Release-Build & Signierung (Windows, Tag v*)
├── public/                         # PWA-Manifest-Icons
├── src/
│   ├── components/                 # Keypads, Scoreboards, Charts, Heatmap, Modals
│   │   └── ui/                     # Basiskomponenten (BaseModal, ErrorBoundary, PlayerAvatar, ...)
│   ├── context/                    # SettingsContext
│   ├── hooks/                      # Spielfluss-, Profil-, Plattform- & Shortcut-Hooks
│   ├── i18n/                       # Synchronisierte EN / DE Übersetzungen
│   ├── lib/                        # Reine TS-Engines & Hilfsmodule
│   │   └── __tests__/              # Vitest Unit-Tests (22 Suiten, 178 Tests)
│   ├── platform/                   # PlatformBridge, tauriBridge, webBridge, runtime
│   ├── screens/                    # 18 Screens (Menü, Setup, Matches, Training, Turnier, Stats, TV)
│   ├── App.tsx                     # Root-Navigation & globale Koordination
│   └── main.tsx                    # Einstiegspunkt & dynamisches Laden der Bridge
├── src-tauri/
│   ├── capabilities/default.json   # Minimale Tauri-v2-Rechte
│   ├── icons/                      # App-Icons
│   ├── src/
│   │   ├── main.rs                 # Typsichere IPC-Commands & Plugins
│   │   └── storage.rs              # SQLite-Manager, Limits, Backups & Restore
│   ├── Cargo.toml                  # Rust-Abhängigkeiten & Plugins
│   └── tauri.conf.json             # Fensterkonfiguration, CSP, Updater-Endpoints
├── ARCHITECTURE.md                 # Diese Architektur-Übersicht (lebendes Dokument)
├── ARCHITECTURE_AND_RULES.md       # Verbindliche Leitplanken & Sicherheitsregeln
├── CODE_OF_CONDUCT.md              # Verhaltenskodex
└── ROADMAP.md                      # Roadmap v0.3.0 → v1.0.0
```

---

## 4. Domänen-Engines (`src/lib/`)

| Bereich | Module |
| :--- | :--- |
| **Match-Modi** | `x01Engine.ts`, `checkout.ts`, `botEngine.ts`, `cricketEngine.ts`, `cricketBotEngine.ts`, `aroundTheClockEngine.ts`, `shanghaiEngine.ts`, `killerEngine.ts`, `halveItEngine.ts` |
| **Solo-Training** | `checkoutTrainerEngine.ts`, `bobs27Engine.ts`, `jdcChallengeEngine.ts`, `customSegmentEngine.ts` |
| **Turnier & Liga** | `tournamentEngine.ts`, `leagueEngine.ts`, `playerOrder.ts` |
| **Statistik & Export** | `statsEngine.ts`, `dartboardStats.ts`, `matchCard.ts`, `matchCardCanvas.ts` |
| **UX, Audio & System** | `keybindings.ts`, `playerProfileMeta.ts`, `scoreboard.ts`, `sounds.ts`, `storage.ts`, `constants.ts` |

---

## 5. Persistenz & Backup-Konzept

- **Desktop (SQLite):** `Documents/DartScorerPro/dart-scorer.db` (`WAL`-Modus, `rusqlite` bundled). Speicherort ist über `storage-location.json` anpassbar (`VACUUM INTO`).
- **Automatische Backups:** Rollierende Backups im Unterordner `backups/` (maximal `10` Dateien). Vor jedem Restore wird ein `pre-restore`-Snapshot erzeugt.
- **Web / PWA:** `localStorage` über `webBridge.ts` mit denselben Runtime-Validatoren (`normalizePlayer`, `sanitizeSettings`, `normalizeMatchRecord`, `normalizeActiveMatch`).
- **Validierungsgrenzen (Auszug):** `MAX_PLAYERS = 200`, `MAX_PLAYER_NAME_LEN = 50`, `MAX_BACKUP_BYTES = 2 MB`, strikte Pfad-/Dateinamenprüfung gegen Path-Traversal und Symlinks in Rust.

---

## 6. Sicherheit & Tauri-v2-Grenzen

- **Capabilities (`src-tauri/capabilities/default.json`):** Minimal gehalten; keine Frontend-Rechte für `fs`, `http`, `shell` oder `dialog`.
- **Content Security Policy (`src-tauri/tauri.conf.json`):** Striktes `script-src 'self'`; `connect-src` erlaubt nur `self`, `ipc:`, `http://ipc.localhost` sowie die Updater-Endpunkte (`https://github.com`, `https://objects.githubusercontent.com`).
- **Updater:** Signierte Releases über `tauri-plugin-updater` und `tauri-plugin-process` (`latest.json` aus GitHub Releases).
- **Fensterstatus:** Persistenz über `tauri-plugin-window-state`.

---

## 7. Build, Tests & Qualitätssicherung

```bash
npm run typecheck      # Strikte TypeScript-Prüfung
npm test               # Vitest (aktuell 22 Testdateien, 178 Tests)
npm run build          # Web/PWA-Build (dist/)
npm run build:desktop  # Desktop-Frontend ohne Service Worker
npm run desktop:build  # Native Tauri-v2-Installer
cargo test --manifest-path src-tauri/Cargo.toml
```

---

## 8. Revisionshistorie

| Version | Datum | Änderung |
| :--- | :--- | :--- |
| `v0.3.0` | 2026-12-20 | Erstfassung von `ARCHITECTURE.md` passend zum Stand v0.3.0 (Multi-Step Redo, Custom Keybindings, Player Avatars, Window State, Turnier/Liga, Match-Card PNG). |
