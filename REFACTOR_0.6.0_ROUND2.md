# LifeDock 0.6.0 — Code organization pass

This pass consolidates repeated page-level code into feature modules without changing the persisted data schema or Tauri command names.

## Current boundaries

- `src/App.tsx`: application shell, navigation, top-level state orchestration, Tauri event wiring, and routing between main/detached windows.
- `src/features/canvas/`: canvas model, registry, and image import helpers.
- `src/features/pages/UtilityPages.tsx`: settings, launcher/toolbox, and website collection page components.
- `src/features/files/fileIcons.tsx`: shared file-type icon mapping used by both the canvas and launcher.
- `src/style.css`: existing global styles (kept intact in this pass to avoid changing selector precedence).

## Refactor choices

- Moved `ThemeSettings`, `ToolboxPage`, and `WebsitesPage` out of the application shell.
- Consolidated duplicated file-extension icon selection into `fileGlyph`.
- Kept component props and existing callback contracts intact.
- Kept the existing local-storage keys, database payload shapes, Tauri invoke names, and updater configuration unchanged.

## Deliberately not changed

This is a structural refactor, not a feature release. It does not claim to fix desktop dragging, resize behavior, immersive mode, or add new bubble types. Those need focused implementation and runtime verification in a separate pass.
