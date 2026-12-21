# Documentation Review Checklist

Recurring release and milestone gate for **Dart Scorer Pro**.
Complete every applicable item before merging a milestone PR or tagging a `v*` release.

> **Related Documents:** [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) · [`ARCHITECTURE.md`](ARCHITECTURE.md) · [`README.md`](README.md) · [`CODE_OF_CONDUCT.md`](CODE_OF_CONDUCT.md) · [`ROADMAP.md`](ROADMAP.md)

---

## 1. Version & Metadata Sync
- [ ] Version matches across [`package.json`](package.json), [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json), and [`src-tauri/Cargo.toml`](src-tauri/Cargo.toml).
- [ ] Version badge and test badge in [`README.md`](README.md) match the current version and `npm test` output.

## 2. Codebase Inventory & Test Metrics
- [ ] Screen count and names in [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) and [`ARCHITECTURE.md`](ARCHITECTURE.md) match [`src/screens/`](src/screens/).
- [ ] Vitest suite count and total test count match the latest `npm test` run (`src/lib/__tests__/`).
- [ ] Pure engine modules in `src/lib/` and `PlatformBridge` methods in [`src/platform/PlatformBridge.ts`](src/platform/PlatformBridge.ts) are accurately documented.
- [ ] Zero direct `@tauri-apps/*`, `window.__TAURI__`, or `window.__TAURI_INTERNALS__` imports outside [`src/platform/tauriBridge.ts`](src/platform/tauriBridge.ts).

## 3. Security Boundaries (Tauri v2)
- [ ] Capabilities documented in [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) match [`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json) and [`src-tauri/capabilities/main-window.json`](src-tauri/capabilities/main-window.json) (no `fs`, `http`, `shell`, or `dialog` frontend permissions).
- [ ] CSP string documented in [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) matches [`src-tauri/tauri.conf.json`](src-tauri/tauri.conf.json) verbatim (no `null`, no `'unsafe-eval'`, no `'unsafe-inline'` in `script-src`).
- [ ] Rust storage limits, `mode` allowlist, and path-traversal checks in [`src-tauri/src/storage.rs`](src-tauri/src/storage.rs) remain intact and documented.

## 4. CLI Scripts, Links & Revision History
- [ ] Every `npm run ...` and `cargo ...` command listed in [`README.md`](README.md), [`ARCHITECTURE.md`](ARCHITECTURE.md), and [`ARCHITECTURE_AND_RULES.md`](ARCHITECTURE_AND_RULES.md) exists in [`package.json`](package.json) / Cargo.
- [ ] All internal Markdown links and file paths resolve to existing files in the repository.
- [ ] Revision history tables in updated docs (`ARCHITECTURE.md`, `ARCHITECTURE_AND_RULES.md`, `CODE_OF_CONDUCT.md`) include an entry for the release.

## 5. Verification Gate
- [ ] `npm run typecheck` passed.
- [ ] `npm test` passed.
- [ ] `npm run build` (Web/PWA) passed.
- [ ] `npm run build:desktop` (Desktop frontend) passed.
- [ ] *(If Rust/Tauri files changed)* `cargo test --manifest-path src-tauri/Cargo.toml` and `cargo check --manifest-path src-tauri/Cargo.toml` passed.
