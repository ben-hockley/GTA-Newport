# Loading screens

The nine pictures shown while the game loads. The project owner supplied them on 27 December 2026 as `GTA-Port-City-Complete-Collection.zip`. They are not third-party downloads, so they are not in `assets/manifest.json`.

To change or add one, put PNGs of 1672 x 941 pixels in `assets/raw/loading/`, with the logo at the bottom left and the person on the right (`LOGO` in the script makes up for small differences), and run `node tools/loading/art.ts`. The game finds every picture in this folder by itself. [`src/ui/title/loading-screen.ts`](../../src/ui/title/loading-screen.ts) shows them.
