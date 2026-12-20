# Roadmap: Dart Scorer Pro (`v0.3.0` → `v1.0.0`)

Offizielle Entwicklungs-Roadmap vom aktuellen Stand **`v0.3.0`** bis zum offiziellen Release **`v1.0.0`**.

> **Wiederkehrende Pflegepflicht (bei jedem Milestone-Abschluss):**
> Bei jedem Release/Milestone werden [`ARCHITECTURE.md`](ARCHITECTURE.md), [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) und [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) verbindlich gegengeprüft und bei Änderungen an Struktur, Datenmodell, Sicherheitsgrenzen oder Community-/Beitragsregeln automatisch mit überarbeitet (ab Etappe 1 auch über PR-/Release-Checkliste abgesichert).

---

## Übersicht der Etappen

| Etappe | Milestone | Fokus |
| :--- | :--- | :--- |
| 1 | `v0.4.0` | Fundament, Docs, wiederkehrende Doku-Checks & Qualitätssicherung |
| 2 | `v0.5.0` | Oche-Erlebnis & Eingabe *(ohne Dart-Caller / Announcer)* |
| 3 | `v0.6.0` | Turnier, Liga & TV-Broadcast |
| 4 | `v0.7.0` | Deep Stats, Training & Progression |
| 5 | `v0.8.0` | Beta, Plattform-Härtung, A11y & Performance |
| 6 | `v0.9.0` | Vernetzung, Multi-Device & Vereins-Branding *(letztes Feature-Paket vor v1)* |
| 7 | `v0.9.5` / `v1.0.0-rc.1` | Code-Hygiene, Security-Audit, Refactoring & Gesamt-Dokumentation |
| 8 | `v1.0.0` | Offizielles Release |

---

## Etappe 1 · Milestone `v0.4.0` — Fundament, Docs & Qualitätssicherung
> Ziel: Den bestehenden Umfang aus `v0.3.0` sauber dokumentieren, automatisch absichern und wiederkehrende Doku-Pflege verankern.

- [ ] `[chore]` `README.md` auf aktuellen Stand bringen (Badges, Feature-Liste inkl. Turnier/Liga/Match-Card/Redo/Keybindings/Avatare/Window-State, aktuelle Testanzahl, Screenshots/GIFs)
- [ ] `[docs]` `ARCHITECTURE.md` und `CODE_OF_CONDUCT.md` einführen und mit `ARCHITECTURE_AND_RULES.md` verknüpfen
- [ ] `[chore]` Automatisch wiederkehrenden Doku-Review-Prozess einrichten (PR-Template / Release-Checkliste / CI-Erinnerung zur Pflege von `ARCHITECTURE.md`, `ARCHITECTURE_AND_RULES.md` und `CODE_OF_CONDUCT.md` bei jedem Milestone)
- [ ] `[chore]` `ARCHITECTURE_AND_RULES.md` aktualisieren (alle Engines/Testsuites, aktuelle CSP/Capabilities inkl. Updater-Endpoints)
- [ ] `[ci]` Push-/PR-Workflow ergänzen (`npm run typecheck`, `npm test`, `npm run build`, `npm run build:desktop`, `cargo check`, `cargo test`)
- [ ] `[ci]` Automatisierte Release Notes / `CHANGELOG.md` statt Platzhalter-Text in `.github/workflows/release.yml`
- [ ] `[test]` E2E-Smoke-Tests (Playwright) für Kernflows: X01 + Undo/Redo, Cricket, Match-Resume, Profil/Settings
- [ ] `[fix]` SQLite-Schema-Migrations-Tests & Integritäts-Check für Upgrade-Pfade (`v0.1` → `v0.3`)

## Etappe 2 · Milestone `v0.5.0` — Oche-Erlebnis & Eingabe
> Ziel: Noch flüssigere Eingabe und mehr Flexibilität direkt an der Scheibe — bewusst **ohne** Dart-Caller/Announcer.

- [ ] `[feat]` Interaktives SVG-Dartboard als 3. Eingabemodus (Direkt-Klick/Tap, Touch-Zoom/Lupe, Doppel-/Triple-Highlight)
- [ ] `[feat]` Doppel-/Team-Modus (`2v2`) für X01 & Cricket (geteilte Teams, korrekte Wurfreihenfolge & Team-Stats)
- [ ] `[feat]` X01-Handicap / Startpunkte-Ausgleich (z. B. 501 vs. 301 für gemischte Spielstärken)
- [ ] `[feat]` Undo/Redo-Verlaufsvisualisierung & Korrektur einzelner vergangener Aufnahmen
- [ ] `[docs]` Milestone-Review: `ARCHITECTURE.md` (neues Eingabe-/Team-Modell) & `CODE_OF_CONDUCT.md` prüfen und aktualisieren

## Etappe 3 · Milestone `v0.6.0` — Turnier, Liga & TV-Broadcast
> Ziel: Vom Einzelspiel zum kompletten Vereins- oder Spieleabend.

- [ ] `[feat]` Turnier-/Liga-Archiv & Fortsetzen (persistent in SQLite/Storage)
- [ ] `[feat]` TV-Scoreboard für Turnier-Bracket & Liga-Tabelle (Pausen-Ansicht, „Next Up“-Banner)
- [ ] `[feat]` Turnier-Erweiterungen: Seeding (manuell / nach Average), Spiel um Platz 3, Sets & Legs im KO-Modus, optional Cricket-Turnier
- [ ] `[feat]` Liga-Erweiterungen: mehr als 6 Spieler, Head-to-Head als konfigurierbarer Tiebreaker, Freilose (`Bye`)
- [ ] `[feat]` Broadcast-PNG-Export für Bracket & Liga-Tabelle (aufbauend auf `src/lib/matchCardCanvas.ts`)
- [ ] `[docs]` Milestone-Review: `ARCHITECTURE.md` (Turnier-/Liga-Persistenz & TV-Payloads) & `CODE_OF_CONDUCT.md` prüfen und aktualisieren

## Etappe 4 · Milestone `v0.7.0` — Deep Stats, Training & Progression
> Ziel: Mehr analytischer Mehrwert und Motivation für regelmäßiges Solo-Training.

- [ ] `[feat]` Erweiterte X01-Statistiken: First-9-Average-Trend, Ton-Verteilung (`60+`/`100+`/`140+`/`180`), Checkout-Quote nach Restbereich, Doppel-Trainingsempfehlungen
- [ ] `[feat]` Trainings-Historie & Tages-/Wochenroutinen (z. B. Warmup-Abfolge mit Verlaufsgraph)
- [ ] `[feat]` CSV-/JSON-Export für Match-Historie & Statistiken (zusätzlich zum Voll-Backup)
- [ ] `[feat]` Optionale lokale Meilensteine / Achievements (erste 180, High-Finish 100+, 9-/12-Darter, Streaks)
- [ ] `[docs]` Milestone-Review: `ARCHITECTURE.md` (Statistik-/Export-Datenmodell) & `CODE_OF_CONDUCT.md` prüfen und aktualisieren

## Etappe 5 · Milestone `v0.8.0` — Beta, Plattform-Härtung, A11y & Performance
> Ziel: Stabilität, Barrierefreiheit und Plattform-Verlässlichkeit im Praxiseinsatz.

- [ ] `[chore]` Offizielle Plattform-Matrix festlegen & automatisieren (Windows; optional Linux `.AppImage`/`.deb` & macOS `.dmg`)
- [ ] `[a11y]` Barrierefreiheit & Kontrast-Audit (Dark & Sisal Light Mode, Fokus-Ringe, ARIA-Labels, komplette Tastatur-Bedienbarkeit)
- [ ] `[perf]` Bundle- & Render-Profiling (Heatmap, lange Match-Verläufe, Canvas-Export, WebView2-Speicher)
- [ ] `[chore]` Praxistest-Phase am Oche & strukturierte Bug-Triage
- [ ] `[docs]` Milestone-Review: `ARCHITECTURE.md` (Plattform-Matrix & A11y/Perf-Entscheidungen) & `CODE_OF_CONDUCT.md` prüfen und aktualisieren

## Etappe 6 · Milestone `v0.9.0` — Vernetzung, Multi-Device & Branding
> Ziel: Letztes Feature-Paket vor dem großen Final-Audit — weiterhin konsequent Local-First.

- [ ] `[feat]` Lokales LAN-Companion-Scoring (Desktop als Host, Handy per QR-Code als Remote — rein im lokalen Netzwerk, ohne Cloud)
- [ ] `[feat]` Einzel-Profil Export/Import (Statistik-Mitnahme zwischen Geräten)
- [ ] `[feat]` Custom Themes / Vereins-Branding fürs TV-Scoreboard (Farbpalette, Club-Name/Logo)
- [ ] `[docs]` Milestone-Review: `ARCHITECTURE.md` (LAN-Protokoll & Sicherheitsgrenzen!) & `CODE_OF_CONDUCT.md` prüfen und aktualisieren

## Etappe 7 · Milestone `v0.9.5` / `v1.0.0-rc.1` — Code-Hygiene, Security-Audit & Gesamt-Dokumentation
> Ziel: Vollständige Kontrolle, Entschlackung und Härtung des gesamten Projekts vor `v1.0.0`.

- [ ] `[security]` Vollständiger Vulnerability- & Dependency-Check (`npm audit`, `cargo audit`, Tauri-Capabilities-, CSP- & Rust-Path/Input-Review inkl. LAN-Modus)
- [ ] `[refactor]` Code-Hygiene & Altlasten entfernen (ungenutzte Exports, Dead Code, veraltete Platzhalter wie die ungenutzte `'announcer'`-Kategorie in `src/lib/sounds.ts`, konsistente Fehlerbehandlung, keine stillen `catch`-Blöcke)
- [ ] `[refactor]` Architektur- & Grenzcheck (striktes Einhalten von `PlatformBridge`, keine direkten Tauri-Imports in UI, vollständige EN/DE-Synchronität)
- [ ] `[docs]` Komplette Überarbeitung & Finalisierung aller Projektdokumente (`README.md`, `ARCHITECTURE.md`, `ARCHITECTURE_AND_RULES.md`, `CODE_OF_CONDUCT.md`, Datenmodell/SQLite-Schema, Contributor-Guide, Benutzer-Kurzanleitung & Keyboard-Cheatsheet)
- [ ] `[test]` Release-Candidate-Prüfung (`v1.0.0-rc.1`): End-to-End-Checkliste über Web/PWA, Desktop-Installer & Upgrade-Pfad

## Etappe 8 · Milestone `v1.0.0` — Official Release
> Ziel: Rundes, vertrauenswürdiges, langfristig wartbares `v1.0.0`-Release.

- [ ] `[docs]` Offizielle `v1.0.0` Release Notes, Installer-/SmartScreen-Hinweise & PWA-Installationsanleitung
- [ ] `[release]` Synchroner Versions-Bump (`package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`), Git-Tag & Release `v1.0.0`
- [ ] `[test]` Verifizierter Auto-Updater-Test (`v0.3.0` / `v0.9.5` → `v1.0.0`)
