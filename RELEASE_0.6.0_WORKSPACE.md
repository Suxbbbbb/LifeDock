# LifeDock 0.6.0 — Free Desktop System (development build)

## Included in this development pass
- Added user-created file-folder and website-collection desktop bubbles.
- Folder bubbles store local file/folder/program shortcuts; website bubbles store named URLs and open them in the system browser.
- Custom bubbles, their item lists, geometry, visibility, z-order and color are included in the existing versioned canvas persistence format.
- Added persisted desktop zoom controls (65%–150%).
- Added a dedicated bottom-right resize hit-zone for desktop cards, separated from the card drag state to avoid pointer capture collisions.
- Added custom-bubble deletion from the context menu and prevented custom bubbles from being passed to the native-widget detach API.
- Preserved the published updater manifest (`latest.json`) and updater endpoint; this source build is not published.

## Validation status
- Source edits and JSON metadata were inspected.
- Full `npm run build` could not be completed in this environment: dependency installation timed out and the local `node_modules` directory remained incomplete, producing missing TypeScript type-definition errors.
- Windows Tauri packaging and interactive runtime tests have not been performed. This is a development source package, not a signed updater release.
