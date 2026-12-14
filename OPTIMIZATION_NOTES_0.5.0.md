# LifeDock 0.5.0 – optimization pass 1

Base: `LifeDock_0.5.0_Command_Fix.zip`

## Changes

1. Isolated ticking clock state into small clock components. The main `App` no longer updates every second, and clock updates are limited to the clock display that needs them.
2. Throttled canvas drag position updates to one update per animation frame.
3. Debounced canvas/layout persistence to avoid synchronous `localStorage` writes on every pointer movement.
4. Made asynchronous Tauri listener registration safe against component unmounts: late-resolving listener registrations are immediately unlistened, and resize callbacks check disposal state.
5. Moved project-type detection and project-root filesystem canonicalization outside the SQLite mutex. This prevents filesystem latency from blocking unrelated database commands.

## Validation

- TSX transpilation/syntax check: passed (0 diagnostics).
- `tauri.conf.json` and capability JSON parsing: passed.
- Full `npm ci` / `npm run build`: not completed; dependency installation timed out and the offline npm cache lacks at least one package.
- Rust compile: not run; Cargo is unavailable in this environment.
- Windows Tauri runtime and updater: not tested here.

## Compatibility

No database schema changes, no new dependencies, no user data migration, and no updater metadata/signing changes. Existing canvas storage keys and layout formats are preserved.

## Optimization Pass 4
- Split project scanning busy state from editor read/write busy state so a background refresh does not incorrectly disable or unlock editor actions.
- Added save request sequencing. A save finishing after a project/file switch can no longer update the newly selected file's saved baseline or clear its busy state.
- Invalidate pending save UI completions when the active project changes. The write already sent to the backend is allowed to finish for its original project; only stale UI updates are ignored.
- No database schema, persisted data format, or runtime dependencies changed.

## LifeDock 0.5.3 — systematic canvas foundation

- Extracted canvas domain data and persistence normalization to `src/features/canvas/canvasModel.ts`.
- Added schema-versioned canvas serialization while retaining compatibility with the legacy array payload and existing localStorage keys.
- Added bounded field validation, unknown-card filtering, missing-card defaults, and z-index compaction.
- Added saved-layout deletion and bounded layout names; the built-in default layout cannot be overwritten or deleted.
- Pointer drag state now tracks the initiating pointer to avoid unrelated pointer events ending an active drag.
- Release version synchronized to 0.5.3 across npm, Tauri, Cargo and updater metadata.
