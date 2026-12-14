# LifeDock 0.5.0 – Optimization Pass 3

## Changes
- Added request sequencing for project file-tree scans. Results and loading/error state from an older scan can no longer overwrite the currently selected project's state.
- Invalidates in-flight project scans when the selected project changes or the ProjectsPage effect is cleaned up.
- Resets file-tree scroll position when switching projects.
- Added request sequencing for opening project files so a slower earlier file read cannot replace a newer selection.
- Routed manual refresh through the same guarded scan function and disabled refresh while a scan is active.

## Compatibility
- No database schema changes.
- No user data format changes.
- No new dependencies.
- Existing project browsing and editing features remain available.

## Validation
- TypeScript TSX transpilation syntax check: 0 diagnostics.
- `src-tauri/tauri.conf.json` and `src-tauri/capabilities/default.json`: valid JSON.
- Full npm/Vite build, Rust compilation, Windows runtime testing, and updater testing were not run in this environment.
