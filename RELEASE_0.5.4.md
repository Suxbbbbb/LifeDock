# LifeDock 0.5.4 — Harbor Workspace

## 0.5.4 development scope

This release consolidates the six agreed workstreams around the personal desktop:

1. **Canvas foundation** — preserve absolute free placement, z-order, visibility, saved layouts and imported image cards. The narrow-window CSS regression that forced cards into normal document flow has been removed. Pointer drag now rejects secondary clicks and prevents accidental text selection; only registered widgets may be detached into native windows.
2. **Window system** — retain the Tauri detached-widget lifecycle and persisted native window geometry; keep close/reattach behavior explicit and avoid attempting to open unsupported custom image IDs as native windows.
3. **Workspace / project files** — retain project folder association, bounded file-tree scanning, path traversal and symlink protections, text-file allowlisting, 2 MB editor limits and local file editing.
4. **Shortcuts / interaction** — retain drag-and-drop import and direct launch from launcher avatars; keep folder grouping and removal controls.
5. **Theme / stability** — preserve theme settings and responsive surfaces; restore spatial canvas behavior at narrow desktop widths; update the application icon to a lighthouse beacon mark that matches the Harbor identity.
6. **Build / package** — version metadata is advanced to 0.5.4. A local source archive is provided. A signed updater manifest and Windows installer still require a Windows build and the owner's updater signing key; no placeholder signature is published.

## Validation status

- Source archive integrity: passed after packaging (41 files; no corrupt ZIP members).
- TypeScript/TSX syntax transpilation: passed with zero syntax diagnostics. Full TypeScript/Vite build remains pending because `npm ci` timed out and the dependency tree was incomplete.
- Rust/Tauri Windows build: not run here because Cargo is unavailable; run on Windows with the project's installed Rust/Tauri toolchain.
- Updater signing: requires the owner's private updater key and password; the private key is not included in this source archive.

## Compatibility notes

The 0.5.3 SQLite database schema and user data are unchanged. `latest.json` remains the published 0.5.3 manifest until a real 0.5.4 Windows installer is built and signed.


## Harbor identity and interaction follow-up
- Replaced the generic sparkle brand mark with a compact lighthouse-and-water mark.
- Integrated the warm harbor illustration into Tauri PNG and multi-resolution Windows ICO assets.
- Hardened pointer capture and lost-capture cleanup for canvas card dragging and resizing.
- Corrected the duplicate Tauri command attribute and the stale 0.5.3 status-bar version label.
