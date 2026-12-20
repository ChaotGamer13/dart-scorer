<#
.SYNOPSIS
  Erstellt die Milestones (v0.4.0 bis v1.0.0) und alle Issues aus ROADMAP.md auf GitHub.

.DESCRIPTION
  Voraussetzung: GitHub CLI (`gh`) ist installiert und authentifiziert (`gh auth login`).
  Mit `-DryRun` werden alle geplanten Milestones und Issues nur ausgegeben.

.EXAMPLE
  .\scripts\sync-github-roadmap.ps1 -DryRun
  .\scripts\sync-github-roadmap.ps1
#>
param(
  [string]$Repo = "ChaotGamer13/dart-scorer",
  [switch]$DryRun
)

$ErrorActionPreference = "Stop"

if (-not $DryRun -and -not (Get-Command gh -ErrorAction SilentlyContinue)) {
  Write-Error "GitHub CLI ('gh') wurde nicht gefunden. Installiere es z.B. mit: winget install GitHub.cli && gh auth login"
  exit 1
}

$labels = @(
  @{ name = "feat"; color = "1F8A4C"; description = "Neue Funktion" },
  @{ name = "fix"; color = "D93F0B"; description = "Fehlerbehebung / Stabilitaet" },
  @{ name = "chore"; color = "6E7781"; description = "Wartung, Prozess & Tooling" },
  @{ name = "docs"; color = "0969DA"; description = "Dokumentation" },
  @{ name = "ci"; color = "5319E7"; description = "CI/CD & Release-Automation" },
  @{ name = "test"; color = "FBCA04"; description = "Tests & Qualitaetssicherung" },
  @{ name = "a11y"; color = "0E8A16"; description = "Barrierefreiheit & Kontrast" },
  @{ name = "perf"; color = "E99695"; description = "Performance & Bundle-Groesse" },
  @{ name = "security"; color = "B60205"; description = "Sicherheit & Audits" },
  @{ name = "refactor"; color = "C2E0C6"; description = "Refactoring & Code-Hygiene" },
  @{ name = "release"; color = "0052CC"; description = "Release-Vorbereitung" }
)

$milestones = @(
  @{
    title = "v0.4.0 - Fundament, Docs & Qualitaetssicherung"
    description = "Etappe 1: Bestehenden v0.3.0-Stand dokumentieren, CI/E2E aufbauen und wiederkehrende Doku-Pflege verankern."
    issues = @(
      @{ label = "chore"; title = "README.md auf aktuellen Stand bringen"; body = "Badges, Feature-Liste (Turnier/Liga, Match-Card PNG, Redo, Keybindings, Avatare, Window-State), aktuelle Testanzahl und Screenshots/GIFs aktualisieren." },
      @{ label = "docs"; title = "ARCHITECTURE.md & CODE_OF_CONDUCT.md einfuehren und verlinken"; body = "Lebende Architektur-Dokumentation und Contributor Covenant v2.1 im Repo einfuehren und mit README.md sowie ARCHITECTURE_AND_RULES.md verknuepfen." },
      @{ label = "chore"; title = "Wiederkehrenden Doku-Review-Prozess einrichten"; body = "PR-Template / Release-Checkliste einrichten, damit ARCHITECTURE.md, ARCHITECTURE_AND_RULES.md und CODE_OF_CONDUCT.md bei jedem Milestone automatisch mit ueberarbeitet werden." },
      @{ label = "chore"; title = "ARCHITECTURE_AND_RULES.md aktualisieren"; body = "Alle Engines/Testsuites sowie aktuelle CSP- & Updater-Endpoints dokumentieren." },
      @{ label = "ci"; title = "Push-/PR-CI-Workflow ergaenzen"; body = "Automatisch typecheck, vitest, build, build:desktop, cargo check und cargo test auf Push/PR ausfuehren." },
      @{ label = "ci"; title = "Automatisierte Release Notes / CHANGELOG.md im Release-Workflow"; body = "Platzhalter-Text in .github/workflows/release.yml durch generierte Release Notes / CHANGELOG.md ersetzen." },
      @{ label = "test"; title = "E2E-Smoke-Tests (Playwright) fuer Kernflows"; body = "Kernflows abdecken: X01 + Undo/Redo, Cricket, Match-Resume, Profil/Settings." },
      @{ label = "fix"; title = "SQLite-Schema-Migrations-Tests & Integritaets-Check"; body = "Upgrade-Pfade (v0.1 -> v0.3) und DB-Integritaet automatisiert absichern." }
    )
  },
  @{
    title = "v0.5.0 - Oche-Erlebnis & Eingabe"
    description = "Etappe 2: Eingabe- & Spielkomfort am Oche (bewusst ohne Dart-Caller/Announcer)."
    issues = @(
      @{ label = "feat"; title = "Interaktives SVG-Dartboard als 3. Eingabemodus"; body = "Direkt-Klick/Tap auf Segmente mit Touch-Zoom/Lupe und Doppel-/Triple-Highlight." },
      @{ label = "feat"; title = "Doppel-/Team-Modus (2v2) fuer X01 & Cricket"; body = "Geteilte Teams, korrekte Wurfreihenfolge und Team-Statistiken." },
      @{ label = "feat"; title = "X01-Handicap / Startpunkte-Ausgleich"; body = "Individuelle Startpunkte (z.B. 501 vs. 301) fuer gemischte Spielstaerken." },
      @{ label = "feat"; title = "Undo/Redo-Verlaufsvisualisierung & Korrektur vergangener Aufnahmen"; body = "Schnelles Korrigieren einzelner zurueckliegender Aufnahmen statt reinem Schritt-fuer-Schritt-Undo." },
      @{ label = "docs"; title = "Milestone-Review v0.5.0: ARCHITECTURE.md & CODE_OF_CONDUCT.md"; body = "Wiederkehrende Ueberarbeitung von ARCHITECTURE.md (neues Eingabe-/Team-Modell) und CODE_OF_CONDUCT.md." }
    )
  },
  @{
    title = "v0.6.0 - Turnier, Liga & TV-Broadcast"
    description = "Etappe 3: Vom Einzelspiel zum kompletten Vereins- oder Spieleabend."
    issues = @(
      @{ label = "feat"; title = "Turnier-/Liga-Archiv & Fortsetzen"; body = "Abgeschlossene und laufende Turniere/Ligen persistent in SQLite/Storage speichern." },
      @{ label = "feat"; title = "TV-Scoreboard fuer Turnier-Bracket & Liga-Tabelle"; body = "Pausen-Ansicht zwischen Matches inkl. Next-Up-Banner auf dem zweiten Bildschirm." },
      @{ label = "feat"; title = "Turnier-Erweiterungen (Seeding, Platz 3, Sets & Legs, Cricket)"; body = "Manuelles/Average-basiertes Seeding, Spiel um Platz 3, Sets & Legs im KO-Modus und optionales Cricket-Turnier." },
      @{ label = "feat"; title = "Liga-Erweiterungen (>6 Spieler, H2H-Tiebreaker, Byes)"; body = "Groessere Ligen, konfigurierbarer Head-to-Head-Tiebreaker und Freilose." },
      @{ label = "feat"; title = "Broadcast-PNG-Export fuer Bracket & Liga-Tabelle"; body = "Aufbauend auf src/lib/matchCardCanvas.ts exportierbare PNG-Grafiken fuer Turniere und Tabellen." },
      @{ label = "docs"; title = "Milestone-Review v0.6.0: ARCHITECTURE.md & CODE_OF_CONDUCT.md"; body = "Wiederkehrende Ueberarbeitung von ARCHITECTURE.md (Persistenz & TV-Payloads) und CODE_OF_CONDUCT.md." }
    )
  },
  @{
    title = "v0.7.0 - Deep Stats, Training & Progression"
    description = "Etappe 4: Tieferer analytischer Mehrwert und Motivation im Solo-Training."
    issues = @(
      @{ label = "feat"; title = "Erweiterte X01-Statistiken"; body = "First-9-Average-Trend, Ton-Verteilung (60+/100+/140+/180), Checkout-Quote nach Restbereich und Doppel-Empfehlungen." },
      @{ label = "feat"; title = "Trainings-Historie & Tages-/Wochenroutinen"; body = "Warmup-Abfolgen (z.B. Bob's 27 -> Checkout -> Custom Segment) mit Verlaufsgraphen." },
      @{ label = "feat"; title = "CSV-/JSON-Export fuer Match-Historie & Statistiken"; body = "Gezielter Datenexport zusaetzlich zum bestehenden Voll-Backup." },
      @{ label = "feat"; title = "Lokale Meilensteine / Achievements"; body = "Optionale, dezente Erfolge (erste 180, High-Finish 100+, 9-/12-Darter, Streaks)." },
      @{ label = "docs"; title = "Milestone-Review v0.7.0: ARCHITECTURE.md & CODE_OF_CONDUCT.md"; body = "Wiederkehrende Ueberarbeitung von ARCHITECTURE.md (Statistik-/Export-Datenmodell) und CODE_OF_CONDUCT.md." }
    )
  },
  @{
    title = "v0.8.0 - Beta, Plattform-Haertung, A11y & Performance"
    description = "Etappe 5: Stabilitaet, Barrierefreiheit und Plattform-Verlaesslichkeit im Praxiseinsatz."
    issues = @(
      @{ label = "chore"; title = "Offizielle Plattform-Matrix festlegen & automatisieren"; body = "Windows sowie optional Linux (.AppImage/.deb) und macOS (.dmg) in der Build-Matrix klaeren." },
      @{ label = "a11y"; title = "Barrierefreiheit & Kontrast-Audit"; body = "Dark & Sisal Light Mode, Fokus-Ringe, ARIA-Labels und vollstaendige Tastatur-Bedienbarkeit pruefen." },
      @{ label = "perf"; title = "Bundle- & Render-Profiling"; body = "Heatmap, lange Match-Verlaeufe, Canvas-Export und WebView2-Speicherverbrauch optimieren." },
      @{ label = "chore"; title = "Praxistest-Phase am Oche & Bug-Triage"; body = "Systematisches Testen im echten Betrieb und Priorisierung offener Fehler vor v0.9.0." },
      @{ label = "docs"; title = "Milestone-Review v0.8.0: ARCHITECTURE.md & CODE_OF_CONDUCT.md"; body = "Wiederkehrende Ueberarbeitung von ARCHITECTURE.md (Plattform-Matrix & A11y/Perf) und CODE_OF_CONDUCT.md." }
    )
  },
  @{
    title = "v0.9.0 - Vernetzung, Multi-Device & Branding"
    description = "Etappe 6: Letztes Feature-Paket vor dem Final-Audit — weiterhin Local-First."
    issues = @(
      @{ label = "feat"; title = "Lokales LAN-Companion-Scoring (QR-Remote)"; body = "Desktop als lokaler Host, Smartphone per QR-Code als Remote-Eingabe — ohne Cloud." },
      @{ label = "feat"; title = "Einzel-Profil Export/Import"; body = "Einzelne Spielerprofile inkl. Statistiken zwischen Geraeten austauschen." },
      @{ label = "feat"; title = "Custom Themes / Vereins-Branding fuers TV-Scoreboard"; body = "Anpassbare Farbpalette, Vereinsname und optionales Logo." },
      @{ label = "docs"; title = "Milestone-Review v0.9.0: ARCHITECTURE.md & CODE_OF_CONDUCT.md"; body = "Wiederkehrende Ueberarbeitung von ARCHITECTURE.md (LAN-Protokoll & Sicherheitsgrenzen) und CODE_OF_CONDUCT.md." }
    )
  },
  @{
    title = "v0.9.5 - Code-Hygiene, Security-Audit & Gesamt-Doku (RC)"
    description = "Etappe 7: Vollstaendige Kontrolle, Entschlackung, Security-Check und Dokumentation direkt vor v1.0.0."
    issues = @(
      @{ label = "security"; title = "Vollstaendiger Vulnerability- & Dependency-Check"; body = "npm audit, cargo audit, Tauri-Capabilities-, CSP- und Rust-Path/Input-Review inkl. LAN-Modus." },
      @{ label = "refactor"; title = "Code-Hygiene & Altlasten entfernen"; body = "Ungenutzte Exports, Dead Code, veraltete Platzhalter (z.B. ungenutzte announcer-Kategorie in src/lib/sounds.ts) und konsistente Fehlerbehandlung." },
      @{ label = "refactor"; title = "Architektur- & Grenzcheck"; body = "PlatformBridge-Disziplin, keine direkten Tauri-Imports in UI, vollstaendige EN/DE-Synchronitaet pruefen." },
      @{ label = "docs"; title = "Gesamt-Dokumentation finalisieren"; body = "README.md, ARCHITECTURE.md, ARCHITECTURE_AND_RULES.md, CODE_OF_CONDUCT.md, SQLite-Schema, Contributor-Guide & Keyboard-Cheatsheet komplett ueberarbeiten." },
      @{ label = "test"; title = "Release-Candidate-Pruefung (v1.0.0-rc.1)"; body = "Vollstaendige End-to-End-Checkliste ueber Web/PWA, Desktop-Installer und Upgrade-Pfad." }
    )
  },
  @{
    title = "v1.0.0 - Official Release"
    description = "Etappe 8: Offizielles, signiertes v1.0.0-Release."
    issues = @(
      @{ label = "docs"; title = "Offizielle v1.0.0 Release Notes & Anleitungen"; body = "Release Notes, Installer-/SmartScreen-Hinweise und PWA-Installationsanleitung finalisieren." },
      @{ label = "release"; title = "Synchroner Versions-Bump, Git-Tag & Release v1.0.0"; body = "package.json, src-tauri/tauri.conf.json und src-tauri/Cargo.toml synchron auf 1.0.0 heben, taggen und releasen." },
      @{ label = "test"; title = "Verifizierter Auto-Updater-Test auf v1.0.0"; body = "Update-Pfad von v0.3.0 / v0.9.5 auf v1.0.0 Ende-zu-Ende testen." }
    )
  }
)

foreach ($lbl in $labels) {
  if ($DryRun) {
    Write-Host "[DRY] Label: $($lbl.name) (#$($lbl.color))"
  } else {
    gh label create $lbl.name --repo $Repo --color $lbl.color --description $lbl.description --force | Out-Null
  }
}

$existingMilestones = @{}
if (-not $DryRun) {
  $msJson = gh api "repos/$Repo/milestones?state=all&per_page=100" | ConvertFrom-Json
  foreach ($m in $msJson) {
    $existingMilestones[$m.title] = $m.number
  }
}

foreach ($ms in $milestones) {
  if ($DryRun) {
    Write-Host "`n[DRY] Milestone: $($ms.title)"
  } else {
    if (-not $existingMilestones.ContainsKey($ms.title)) {
      $created = gh api "repos/$Repo/milestones" -X POST -f title="$($ms.title)" -f description="$($ms.description)" | ConvertFrom-Json
      $existingMilestones[$ms.title] = $created.number
      Write-Host "Milestone erstellt: $($ms.title)"
    } else {
      Write-Host "Milestone vorhanden: $($ms.title)"
    }
  }

  foreach ($issue in $ms.issues) {
    if ($DryRun) {
      Write-Host "  [DRY] Issue [$($issue.label)]: $($issue.title)"
    } else {
      gh issue create `
        --repo $Repo `
        --title $issue.title `
        --body $issue.body `
        --label $issue.label `
        --milestone $ms.title | Out-Null
      Write-Host "  Issue erstellt: $($issue.title)"
    }
  }
}

Write-Host "`nFertig! (DryRun=$DryRun)"
