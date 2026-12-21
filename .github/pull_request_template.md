## Summary

<!-- Briefly describe what this PR changes and why. -->

## Type of Change

- [ ] Feature
- [ ] Bug fix
- [ ] Refactor / Cleanup
- [ ] Documentation / Governance
- [ ] Release / Milestone

## Guardrails & Security Check

- [ ] No direct `@tauri-apps/*`, `window.__TAURI__`, or `window.__TAURI_INTERNALS__` imports outside `src/platform/tauriBridge.ts`.
- [ ] Tauri capabilities (`src-tauri/capabilities/*.json`) and CSP (`src-tauri/tauri.conf.json`) were not weakened.
- [ ] Pure game engines in `src/lib/` remain free of React/DOM dependencies (where applicable).

## Mandatory Documentation Review

- [ ] Checked against [`DOCS_REVIEW_CHECKLIST.md`](../DOCS_REVIEW_CHECKLIST.md) — updated `README.md`, `ARCHITECTURE.md`, `ARCHITECTURE_AND_RULES.md`, and/or `CODE_OF_CONDUCT.md` if screens, engines, scripts, test counts, CSP, capabilities, or versions changed (or confirmed no doc changes are needed).

## Verification

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run build:desktop`
- [ ] `cargo test --manifest-path src-tauri/Cargo.toml` *(if Rust/SQLite/Tauri files changed)*
