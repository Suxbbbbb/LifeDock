# LifeDock 0.6.0 — Code optimization pass

## Scope

This pass focuses on reducing repeated canvas work, centralizing layout normalization, and keeping the source archive clean without changing the persisted layout schema or Tauri updater configuration.

## Changes

- Reworked `canvasModel.ts` around small validation/normalization helpers (`isRecord`, `finite`, `safeColor`, `normalizeItems`, `normalizePosition`). Legacy array layouts and the versioned envelope remain accepted.
- Indexed canvas cards by ID with a memoized `Map`; visibility and style lookups now use constant-time lookup rather than repeatedly scanning the cards array.
- Memoized the image-card and custom-card render collections so each render does not repeat the same filtering work.
- Removed the bundled `node_modules` directory from the source archive. Dependencies remain declared in `package.json` and pinned by `package-lock.json`; install them with `npm ci` on the target machine.
- Left Rust/Tauri updater keys, endpoints, release metadata, and existing application data formats unchanged.

## Validation status

- Source archive contents and JSON configuration are checked when packaging.
- A full TypeScript/Vite build could not be completed in this environment because dependency installation timed out. Run `npm ci` followed by `npm run build` on a network-enabled development machine before release.
- Windows Tauri compilation and runtime interaction tests remain required; this package is an optimized source build, not a signed installer.
