# LifeDock Harbor Visual Direction

## 0.5.3 Harbor design pass

- Added a lightweight, inline SVG harbor illustration to the personal-space canvas.
- The scene includes a lighthouse, sailboat, sea lines, and distant birds.
- The illustration is decorative only (`aria-hidden`, `pointer-events: none`) and sits behind draggable canvas cards.
- Its line color follows the canvas accent color; opacity is reduced in light mode and on narrower layouts.
- Motion is deliberately subtle and respects `prefers-reduced-motion`.
- No database schema, user data, updater endpoint, signing key, or release metadata was changed.

The next design pass can extend the same visual language with restrained page-specific motifs: chart marks for projects, message-in-a-bottle details for ideas, tool-shed labels for shortcuts, and nautical map details for saved websites.
