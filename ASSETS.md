# Assets

Every outside asset, font or sound: source and licence.

| Asset | Used for | Source | Licence |
| --- | --- | --- | --- |
| assets-src/textures/door.jpg | Door wood print | Poly Haven, "Oak Veneer 01", https://polyhaven.com/a/oak_veneer_01 | CC0 |
| assets-src/textures/lino.jpg | Room floor | Poly Haven, "Linoleum Brown", https://polyhaven.com/a/linoleum_brown | CC0 |
| assets-src/textures/stairwell-wall.jpg | Stairwell paint | Poly Haven, "Painted Plaster Wall", https://polyhaven.com/a/painted_plaster_wall | CC0 |
| assets-src/textures/stairwell-floor.jpg | Stairwell stone floor | Poly Haven, "Terrazzo Tiles", https://polyhaven.com/a/terrazzo_tiles | CC0 |
| assets-src/textures/ceiling.jpg | Ceiling panels | Poly Haven, "Ceiling Interior", https://polyhaven.com/a/ceiling_interior | CC0 |
| assets-src/textures/plastic.jpg | Plastic, steel, chair, frame, edging, laminate, chipboard, mat, lamp, mug, TV, computer, window, radiator, fittings, bookcase, shelf and picture frames | Poly Haven, "Plastered Wall 04", https://polyhaven.com/a/plastered_wall_04 | CC0 |
| assets-src/textures/wallpaper.svg | Wallpaper motif | Drawn for this project | Own work |
| public/textures/outside*.png | The view from the window | Painted by `scripts/outside.ts` | Own work |
| public/textures/print/logo.png | The Proposales logo on the suitcase figurine, used exactly as supplied by Rustam. `src/engine/assets.ts` switches to the plain `logo-plain.png` by changing one line | Supplied by Rustam | Trademark of Proposales. The only real logo in the project; remove it if they say no |
| public/clips/*.mp4 | The TV's films, with their sound | Supplied by Rustam in `assets-raw/` | The pictures are Rustam's own TouchDesigner work. Their sound is played at Rustam's request; whether the music in them may be played on a public site has not been checked |
| src/engine/effects.ts | Lock, door, light timer, strip light, PC fan, stairwell, radiator, cereal box, keys and static | Made in code for this project. No recordings | No outside material |
| Font: Titan One | Cereal box titles | https://github.com/google/fonts/tree/main/ofl/titanone. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: Paytone One | Headings in the cereal box text. `src/ui/carton-display.woff2` is a Latin subset, renamed because the licence reserves the original name. Copyright 2011 The Paytone Project Authors | https://github.com/google/fonts/tree/main/ofl/paytoneone | SIL OFL 1.1 |
| Font: Barlow Condensed (SemiBold, Bold) | All small text on screen (`src/ui/barlow-condensed-semibold.woff2`, a Latin subset), cereal box, printed CV, slot flap, sticker | https://github.com/google/fonts/tree/main/ofl/barlowcondensed. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: Courier Prime (Regular, Bold) | Price sticker and date stamp on the cereal box | https://github.com/google/fonts/tree/main/ofl/courierprime. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: VT323 | The computer's desktop. `src/ui/desk.woff2` is a Latin subset under the name "Desk". Copyright 2011 The VT323 Project Authors | https://github.com/google/fonts/tree/main/ofl/vt323 | SIL OFL 1.1 |
| Font: Besley | Diplomas and one book cover (download to `assets-src/print/fonts/Besley.ttf`, git-ignored), the opened job books and the leaflets (`src/ui/page.woff2`, a Latin subset under the name "Page"). Copyright 2020 The Besley Project Authors | https://github.com/google/fonts/tree/main/ofl/besley | SIL OFL 1.1 |
| Font: Archivo (variable, width and weight) | Book covers and calendar. Download to `assets-src/print/fonts/Archivo.ttf` before `npm run print` (git-ignored). Copyright 2020 The Archivo Project Authors | https://github.com/google/fonts/tree/main/ofl/archivo | SIL OFL 1.1 |

**Weather data:** [Open-Meteo](https://open-meteo.com), CC BY 4.0, fetched by the server while it runs. Nothing from it is stored in the project.
