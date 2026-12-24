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
| public/textures/print/logo.png | The Proposales logo on the suitcase figurine, used exactly as supplied by Rustam. `src/engine/assets.ts` switches to the plain `logo-plain.png` by changing one line. The same file is cut out of the filled square on the Proposales book, `book_1.png`: an empty `logo` in `assets-src/print/book.html` and `npm run print -- book_1` takes it away | Supplied by Rustam | Trademark of Proposales, which allows its employees to use its logo |
| assets-src/print/stockholms-universitet.png, printed in public/textures/print/diplomas.png | The seal and name of Stockholm University on the degree, cut from the picture of Rustam's own degree certificate, enlarged and cleaned to one navy | Supplied by Rustam | Mark of Stockholm University. On the degree by Rustam's decision, nowhere else |
| public/textures/print/ad.webp | The newspaper ad on the noticeboard | A finished picture supplied by Rustam, only made smaller by `npm run print -- ad`. The photo in it is Rustam's own. Its fonts are Anton (https://github.com/google/fonts/tree/main/ofl/anton), Libre Franklin (https://github.com/google/fonts/tree/main/ofl/librefranklin) and Old Standard TT (https://github.com/google/fonts/tree/main/ofl/oldstandardtt); only the picture of the letters is shipped | Photo and picture: Rustam's own. Fonts: SIL Open Font License 1.1 |
| public/clips/*.mp4 | The TV's films, with their sound | Supplied by Rustam in `assets-raw/` | The pictures are Rustam's own TouchDesigner work. Their sound is played at Rustam's request; whether the music in them may be played on a public site has not been checked |
| public/audio/music.mp3 | The music in the apartment | Supplied by Rustam in `assets-raw/music/`. The file's own tags name it: "During the Test...", Shoji Meguro, Persona 3 Original Soundtrack, 2006. `npm run audio` cuts one time round of it | A commercial recording. No licence for playing it on a public site is known. Rustam's decision, listed in `MISSING.md` |
| public/audio, everything else | The small sounds, see "Sounds" below | BigSoundBank | CC0 |
| src/engine/effects.ts, src/engine/sound.ts | The stairwell's air and its echo, and the hum of the TV's tube under a film without sound | **Still made in code.** No recording of an empty stairwell or a humming tube was found | No outside material |
| tests/blog/*.png | Pictures in the sample posts, only in tests | Drawn in code for this project | Own work |
| Font: Titan One | Cereal box titles | https://github.com/google/fonts/tree/main/ofl/titanone. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: Paytone One | Headings in the cereal box text. `src/ui/carton-display.woff2` is a Latin subset, renamed because the licence reserves the original name. Copyright 2011 The Paytone Project Authors | https://github.com/google/fonts/tree/main/ofl/paytoneone | SIL OFL 1.1 |
| Font: Barlow Condensed (SemiBold, Bold) | All small text on screen (`src/ui/barlow-condensed-semibold.woff2`, a Latin subset), cereal box, printed CV, slot flap, sticker | https://github.com/google/fonts/tree/main/ofl/barlowcondensed. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: Liberation Sans (Regular, Bold, Italic) | The printed CV in the hand (`assets-src/print/cv_page.html`), from the fonts installed on the computer. Only the picture of the letters is shipped. Copyright 2012 Red Hat, Inc. | https://github.com/liberationfonts/liberation-fonts | SIL OFL 1.1 |
| Font: Courier Prime (Regular, Bold) | Price sticker and date stamp on the cereal box | https://github.com/google/fonts/tree/main/ofl/courierprime. Download to `assets-src/print/fonts/` before `npm run print` (git-ignored) | SIL OFL 1.1 |
| Font: VT323 | The computer's desktop. `src/ui/desk.woff2` is a Latin subset under the name "Desk". Copyright 2011 The VT323 Project Authors | https://github.com/google/fonts/tree/main/ofl/vt323 | SIL OFL 1.1 |
| Font: Besley | Diplomas and one book cover (download to `assets-src/print/fonts/Besley.ttf`, git-ignored), the opened job books, the leaflets, and the CV and blog in the computer (`src/ui/page.woff2`, a Latin subset under the name "Page"). Copyright 2020 The Besley Project Authors | https://github.com/google/fonts/tree/main/ofl/besley | SIL OFL 1.1 |
| Font: EB Garamond | The capitals on the degree and the G on the GlorifyTC book. `assets-src/print/degree-capitals.woff2` is a subset, A to Z. Copyright 2017 The EB Garamond Project Authors | https://github.com/google/fonts/tree/main/ofl/ebgaramond | SIL OFL 1.1 |
| Font: Gelasio (Regular, Italic) | The text on the degree. `assets-src/print/degree.woff2` and `degree-italic.woff2` are Latin subsets. Copyright 2022 The Gelasio Project Authors | https://github.com/google/fonts/tree/main/ofl/gelasio | SIL OFL 1.1 |
| Font: Archivo (variable, width and weight) | Book covers, and the print on the calendar (`src/ui/calendar.woff2`, only the letters of its months and name, weight 780 and width 88, under the name "Calendar Print"). For the book covers, download to `assets-src/print/fonts/Archivo.ttf` before `npm run print` (git-ignored). Copyright 2020 The Archivo Project Authors | https://github.com/google/fonts/tree/main/ofl/archivo | SIL OFL 1.1 |

**Weather data:** [Open-Meteo](https://open-meteo.com), CC BY 4.0, fetched by the server while it runs. Nothing from it is stored in the project.

## Sounds
All from [BigSoundBank](https://bigsoundbank.com), recorded by Joseph Sardin. Each page linked here says "CC0 (public domain): Free and royalty-free" about its own sound, and was opened and checked on 2026-12-23. The [licence page](https://bigsoundbank.com/licenses.html) names CC0 1.0 Universal. No account was needed.

The originals are not in the project. `npm run audio` fetches them from `https://bigsoundbank.com/UPLOAD/bwf-en/<number>.wav` when they are missing, cuts out the seconds given here, makes them mono, takes off the lowest and highest tones, fades both ends and brings all to one level.

| File | Cut from | Author | Licence |
| --- | --- | --- | --- |
| public/audio/lock-1.mp3 | [Apartment Door, Opening #2](https://bigsoundbank.com/apartment-door-opening-2-s1703.html), `1703.wav`, 0.06 to 0.42 s | Joseph Sardin | CC0 1.0 |
| public/audio/lock-2.mp3 | [Apartment Door, Opening #1](https://bigsoundbank.com/apartment-door-opening-1-s1702.html), `1702.wav`, 0.07 to 0.43 s | Joseph Sardin | CC0 1.0 |
| public/audio/door-1.mp3 | [Apartment Door, Opening #2](https://bigsoundbank.com/apartment-door-opening-2-s1703.html), `1703.wav`, 1.3 to 2.8 s | Joseph Sardin | CC0 1.0 |
| public/audio/shut-1.mp3 | [Apartment Door, Closing #1](https://bigsoundbank.com/apartment-door-closing-1-s1704.html), `1704.wav`, 1.5 to 2.25 s | Joseph Sardin | CC0 1.0 |
| public/audio/stone-1.mp3 | [Step, Shoe on Stone Staircase](https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html), `0606.wav`, 0.33 to 0.59 s | Joseph Sardin | CC0 1.0 |
| public/audio/stone-2.mp3 | [Step, Shoe on Stone Staircase](https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html), `0606.wav`, 0.67 to 0.95 s | Joseph Sardin | CC0 1.0 |
| public/audio/stone-3.mp3 | [Step, Shoe on Stone Staircase](https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html), `0606.wav`, 1.49 to 1.73 s | Joseph Sardin | CC0 1.0 |
| public/audio/stone-4.mp3 | [Step, Shoe on Stone Staircase](https://bigsoundbank.com/step-shoe-on-stone-staircase-s0606.html), `0606.wav`, 2.26 to 2.53 s | Joseph Sardin | CC0 1.0 |
| public/audio/timer-1.mp3 | [Old switch](https://bigsoundbank.com/old-switch-s0540.html), `0540.wav`, 0.16 to 0.3 s | Joseph Sardin | CC0 1.0 |
| public/audio/timer-2.mp3 | [Old switch](https://bigsoundbank.com/old-switch-s0540.html), `0540.wav`, 3.05 to 3.19 s | Joseph Sardin | CC0 1.0 |
| public/audio/timer-3.mp3 | [Old switch](https://bigsoundbank.com/old-switch-s0540.html), `0540.wav`, 6.23 to 6.37 s | Joseph Sardin | CC0 1.0 |
| public/audio/flap-1.mp3 | [Metal mailbox #1](https://bigsoundbank.com/metal-mailbox-1-s1527.html), `1527.wav`, 0.42 to 0.92 s | Joseph Sardin | CC0 1.0 |
| public/audio/flap-2.mp3 | [Metal mailbox #2](https://bigsoundbank.com/metal-mailbox-2-s1528.html), `1528.wav`, 1.8 to 2.25 s | Joseph Sardin | CC0 1.0 |
| public/audio/paper-1.mp3 | [Road map #2](https://bigsoundbank.com/road-map-2-s2797.html), `2797.wav`, 0.16 to 0.86 s | Joseph Sardin | CC0 1.0 |
| public/audio/paper-2.mp3 | [Road map #7](https://bigsoundbank.com/road-map-7-s2802.html), `2802.wav`, 6.32 to 6.82 s | Joseph Sardin | CC0 1.0 |
| public/audio/paper-3.mp3 | [Paper](https://bigsoundbank.com/paper-s0785.html), `0785.wav`, 13.5 to 13.96 s | Joseph Sardin | CC0 1.0 |
| public/audio/lino-1.mp3 | [Steps (slipper on tiling)](https://bigsoundbank.com/steps-slipper-on-tiling-s0179.html), `0179.wav`, 1.48 to 1.84 s | Joseph Sardin | CC0 1.0 |
| public/audio/lino-2.mp3 | [Steps (slipper on tiling)](https://bigsoundbank.com/steps-slipper-on-tiling-s0179.html), `0179.wav`, 4.29 to 4.59 s | Joseph Sardin | CC0 1.0 |
| public/audio/lino-3.mp3 | [Steps (slipper on tiling)](https://bigsoundbank.com/steps-slipper-on-tiling-s0179.html), `0179.wav`, 7.21 to 7.54 s | Joseph Sardin | CC0 1.0 |
| public/audio/hum-1.mp3 | [Neon or transformer #1](https://bigsoundbank.com/neon-or-transformer-1-s2118.html), `2118.wav`, 0.5 s and 2.90 s on, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/fan-1.mp3 | [Computer 1 (Ventilation)](https://bigsoundbank.com/computer-1-ventilation-s0125.html), `0125.wav`, 0.5 s and 1.81 s on, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/radiator-1.mp3 | [Heat expansion](https://bigsoundbank.com/heat-expansion-s3093.html), `3093.wav`, 0.4 to 0.58 s | Joseph Sardin | CC0 1.0 |
| public/audio/radiator-2.mp3 | [Heat expansion](https://bigsoundbank.com/heat-expansion-s3093.html), `3093.wav`, 3.51 to 3.63 s | Joseph Sardin | CC0 1.0 |
| public/audio/radiator-3.mp3 | [Heat expansion](https://bigsoundbank.com/heat-expansion-s3093.html), `3093.wav`, 11.94 to 12.06 s | Joseph Sardin | CC0 1.0 |
| public/audio/card-1.mp3 | [Road map #7](https://bigsoundbank.com/road-map-7-s2802.html), `2802.wav`, 6.4 to 6.72 s over [Closed book #3](https://bigsoundbank.com/closed-book-3-s1412.html), `1412.wav`, 0.26 to 0.36 s | Joseph Sardin | CC0 1.0 |
| public/audio/card-2.mp3 | [Paper](https://bigsoundbank.com/paper-s0785.html), `0785.wav`, 13.52 to 13.86 s over [Closed book #1](https://bigsoundbank.com/closed-book-1-s1410.html), `1410.wav`, 0.41 to 0.51 s | Joseph Sardin | CC0 1.0 |
| public/audio/card_down-1.mp3 | [Closed book #1](https://bigsoundbank.com/closed-book-1-s1410.html), `1410.wav`, 0.41 to 0.55 s over [Road map #7](https://bigsoundbank.com/road-map-7-s2802.html), `2802.wav`, 6.5 to 6.66 s | Joseph Sardin | CC0 1.0 |
| public/audio/card_down-2.mp3 | [Closed book #3](https://bigsoundbank.com/closed-book-3-s1412.html), `1412.wav`, 0.26 to 0.4 s over [Paper](https://bigsoundbank.com/paper-s0785.html), `0785.wav`, 13.6 to 13.76 s | Joseph Sardin | CC0 1.0 |
| public/audio/slide-1.mp3 | [Wooden drawer #2](https://bigsoundbank.com/wooden-drawer-2-s1268.html), `1268.wav`, 0.12 to 0.54 s | Joseph Sardin | CC0 1.0 |
| public/audio/slide-2.mp3 | [Wooden drawer #2](https://bigsoundbank.com/wooden-drawer-2-s1268.html), `1268.wav`, 3.83 to 4.25 s | Joseph Sardin | CC0 1.0 |
| public/audio/book-1.mp3 | [Closed book #2](https://bigsoundbank.com/closed-book-2-s1411.html), `1411.wav`, 0.27 to 0.49 s | Joseph Sardin | CC0 1.0 |
| public/audio/book-2.mp3 | [Pages that Turn #5](https://bigsoundbank.com/pages-that-turn-5-s2212.html), `2212.wav`, 0.95 to 1.4 s | Joseph Sardin | CC0 1.0 |
| public/audio/book_down-1.mp3 | [Closed book #1](https://bigsoundbank.com/closed-book-1-s1410.html), `1410.wav`, 0.41 to 0.59 s | Joseph Sardin | CC0 1.0 |
| public/audio/book_down-2.mp3 | [Closed book #3](https://bigsoundbank.com/closed-book-3-s1412.html), `1412.wav`, 0.26 to 0.44 s | Joseph Sardin | CC0 1.0 |
| public/audio/plastic-1.mp3 | [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), `0630.wav`, 0.56 to 0.86 s | Joseph Sardin | CC0 1.0 |
| public/audio/plastic-2.mp3 | [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), `0630.wav`, 4.65 to 4.92 s | Joseph Sardin | CC0 1.0 |
| public/audio/plastic_down-1.mp3 | [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), `0630.wav`, 0.15 to 0.27 s | Joseph Sardin | CC0 1.0 |
| public/audio/plastic_down-2.mp3 | [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), `0630.wav`, 2.75 to 2.87 s | Joseph Sardin | CC0 1.0 |
| public/audio/plastic_down-3.mp3 | [Plastic cup falling](https://bigsoundbank.com/plastic-cup-falling-s0630.html), `0630.wav`, 17.52 to 17.62 s | Joseph Sardin | CC0 1.0 |
| public/audio/box-1.mp3 | [Cereal in bowl #2](https://bigsoundbank.com/cereal-in-bowl-2-s2072.html), `2072.wav`, 1 to 1.5 s | Joseph Sardin | CC0 1.0 |
| public/audio/box-2.mp3 | [Cereal in bowl #2](https://bigsoundbank.com/cereal-in-bowl-2-s2072.html), `2072.wav`, 1.7 to 2.2 s | Joseph Sardin | CC0 1.0 |
| public/audio/box-3.mp3 | [Cereal in bowl #2](https://bigsoundbank.com/cereal-in-bowl-2-s2072.html), `2072.wav`, 2.4 to 2.9 s | Joseph Sardin | CC0 1.0 |
| public/audio/page-1.mp3 | [Turned Page](https://bigsoundbank.com/turned-page-s0164.html), `0164.wav`, 0.05 to 0.47 s | Joseph Sardin | CC0 1.0 |
| public/audio/page-2.mp3 | [Pages that turn #1](https://bigsoundbank.com/pages-that-turn-s0493.html), `0493.wav`, 11.02 to 11.77 s | Joseph Sardin | CC0 1.0 |
| public/audio/page-3.mp3 | [Pages that Turn #5](https://bigsoundbank.com/pages-that-turn-5-s2212.html), `2212.wav`, 0.06 to 0.86 s | Joseph Sardin | CC0 1.0 |
| public/audio/calendar-1.mp3 | [Great page that turns #1](https://bigsoundbank.com/great-page-that-turns-1-s0363.html), `0363.wav`, 0.45 to 1.1 s | Joseph Sardin | CC0 1.0 |
| public/audio/calendar-2.mp3 | [Great Page that Turns #1](https://bigsoundbank.com/great-page-that-turns-1-s0362.html), `0362.wav`, 0.4 to 1.2 s | Joseph Sardin | CC0 1.0 |
| public/audio/frame-1.mp3 | [Glass, Placed on Table](https://bigsoundbank.com/glass-placed-on-table-s1204.html), `1204.wav`, 16.28 to 16.48 s | Joseph Sardin | CC0 1.0 |
| public/audio/frame-2.mp3 | [Glass, Placed on Table](https://bigsoundbank.com/glass-placed-on-table-s1204.html), `1204.wav`, 32.74 to 33.04 s | Joseph Sardin | CC0 1.0 |
| public/audio/click-1.mp3 | [Raspberry Mouse, Single Click](https://bigsoundbank.com/raspberry-mouse-single-click-s1735.html), `1735.wav`, 0.11 to 0.25 s | Joseph Sardin | CC0 1.0 |
| public/audio/click-2.mp3 | [Computer mouse](https://bigsoundbank.com/computer-mouse-s0029.html), `0029.wav`, 1.53 to 1.72 s | Joseph Sardin | CC0 1.0 |
| public/audio/key-1.mp3 | [Slow Keyboard](https://bigsoundbank.com/slow-keyboard-s1733.html), `1733.wav`, 0.64 to 0.84 s | Joseph Sardin | CC0 1.0 |
| public/audio/key-2.mp3 | [Slow Keyboard](https://bigsoundbank.com/slow-keyboard-s1733.html), `1733.wav`, 2.02 to 2.22 s | Joseph Sardin | CC0 1.0 |
| public/audio/key-3.mp3 | [Slow Keyboard](https://bigsoundbank.com/slow-keyboard-s1733.html), `1733.wav`, 7.69 to 7.88 s | Joseph Sardin | CC0 1.0 |
| public/audio/disk-1.mp3 | [Floppy disk (3.5"), reading](https://bigsoundbank.com/floppy-disk-3-5-reading-s1396.html), `1396.wav`, 4.67 to 5.17 s | Joseph Sardin | CC0 1.0 |
| public/audio/disk-2.mp3 | [Floppy disk (3.5"), reading](https://bigsoundbank.com/floppy-disk-3-5-reading-s1396.html), `1396.wav`, 7.11 to 7.53 s | Joseph Sardin | CC0 1.0 |
| public/audio/button-1.mp3 | [Switch #5](https://bigsoundbank.com/switch-5-s0321.html), `0321.wav`, 0.22 to 0.31 s | Joseph Sardin | CC0 1.0 |
| public/audio/button-2.mp3 | [Switch #5](https://bigsoundbank.com/switch-5-s0321.html), `0321.wav`, 0.77 to 0.84 s | Joseph Sardin | CC0 1.0 |
| public/audio/button-3.mp3 | [Switch #5](https://bigsoundbank.com/switch-5-s0321.html), `0321.wav`, 2.33 to 2.4 s | Joseph Sardin | CC0 1.0 |
| public/audio/static-1.mp3 | [Zapping](https://bigsoundbank.com/zapping-s2134.html), `2134.wav`, 0 to 0.4 s | Joseph Sardin | CC0 1.0 |
| public/audio/rustle-1.mp3 | [Synthetic Coat Rubbed](https://bigsoundbank.com/synthetic-coat-rubbed-s1104.html), `1104.wav`, 0.23 to 0.85 s | Joseph Sardin | CC0 1.0 |
| public/audio/rustle-2.mp3 | [Synthetic Coat Rubbed](https://bigsoundbank.com/synthetic-coat-rubbed-s1104.html), `1104.wav`, 1.38 to 1.96 s | Joseph Sardin | CC0 1.0 |
| public/audio/chair-1.mp3 | [Chair](https://bigsoundbank.com/chair-s0666.html), `0666.wav`, 2.86 to 3.22 s | Joseph Sardin | CC0 1.0 |
| public/audio/chair-2.mp3 | [Chair](https://bigsoundbank.com/chair-s0666.html), `0666.wav`, 14.78 to 15.18 s | Joseph Sardin | CC0 1.0 |
| public/audio/mug-1.mp3 | [Cup on a table](https://bigsoundbank.com/cup-on-a-table-s0627.html), `0627.wav`, 0.23 to 0.43 s | Joseph Sardin | CC0 1.0 |
| public/audio/vhs-1.mp3 | [VCR: Cassette Insertion](https://bigsoundbank.com/vcr-cassette-insertion-s2690.html), `2690.wav`, 0.2 to 0.4 s | Joseph Sardin | CC0 1.0 |
| public/audio/vhs-2.mp3 | [VCR: Cassette Insertion](https://bigsoundbank.com/vcr-cassette-insertion-s2690.html), `2690.wav`, 0.57 to 0.75 s | Joseph Sardin | CC0 1.0 |
| public/audio/rain-1.mp3 | [Rain on Puddle](https://bigsoundbank.com/rain-on-puddle-s1290.html), `1290.wav`, 5 s and 20 s on, single loud drops held back, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/downpour-1.mp3 | [Rain and Thunder #1](https://bigsoundbank.com/rain-and-storm-s0124.html), `0124.wav`, 6.5 s and 19 s on, before the thunder in it, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/wind-1.mp3 | [Wind from inside #1](https://bigsoundbank.com/wind-from-inside-1-s1714.html), `1714.wav`, 44 s and 27 s on, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/city-1.mp3 | [Night after rain](https://bigsoundbank.com/night-after-rain-s0621.html), `0621.wav`, 14 s and 24 s on, made to go round | Joseph Sardin | CC0 1.0 |
| public/audio/bird-1.mp3 | [Common Blackbird #4](https://bigsoundbank.com/common-blackbird-4-s3477.html), `3477.wav`, 0 to 3.05 s | Joseph Sardin | CC0 1.0 |
| public/audio/bird-2.mp3 | [Common Blackbird #5](https://bigsoundbank.com/common-blackbird-5-s3478.html), `3478.wav`, 0 to 3.6 s | Joseph Sardin | CC0 1.0 |
| public/audio/bird-3.mp3 | [Common Blackbird #20](https://bigsoundbank.com/common-blackbird-20-s3493.html), `3493.wav`, 0 to 3.85 s | Joseph Sardin | CC0 1.0 |
| public/audio/bird-4.mp3 | [Common Blackbird #9](https://bigsoundbank.com/common-blackbird-9-s3482.html), `3482.wav`, 0 to 4.55 s | Joseph Sardin | CC0 1.0 |
| public/audio/bird-5.mp3 | [Common Blackbird #10](https://bigsoundbank.com/common-blackbird-10-s3483.html), `3483.wav`, 0 to 3 s | Joseph Sardin | CC0 1.0 |
| public/audio/car-1.mp3 | [Car Passing 50km/h #12](https://bigsoundbank.com/car-passing-50km-h-12-s2996.html), `2996.wav`, 1.5 to 13 s | Joseph Sardin | CC0 1.0 |

## The calendar's cats
Cropped copies are in `assets-src/print/cats/`, and `npm run cats` prints them small and in few colours to `public/textures/cats/`. The page of every photo was opened on 2026-12-23 and says CC0 about that photo: the StockSnap pages name CC0 and link to CC0 1.0, and the Wikimedia Commons page has the CC0 template, confirmed by its reviewer. No people, brands or generated pictures.

| Month | Photo | Author | Licence |
| --- | --- | --- | --- |
| January, `01` | [cat-188088](https://commons.wikimedia.org/wiki/File:Cat-188088_(23698467234).jpg) | www.Pixel.la Free Stock Photos | CC0 1.0 |
| February, `02` | [Animals Cats](https://stocksnap.io/photo/animals-cats-J9K9NR8GB8) | Irene Lasus | CC0 1.0 |
| March, `03` | [Cat Kitten](https://stocksnap.io/photo/cat-kitten-0A5CNJCGRF) | Nirzar Pangarkar | CC0 1.0 |
| April, `04` | [Cat Kitten](https://stocksnap.io/photo/cat-kitten-2VCTHK70N2) | Roman Pohorecki | CC0 1.0 |
| May, `05` | [Cat Grass](https://stocksnap.io/photo/cat-grass-HCAR1QNZOI) | Expect Best | CC0 1.0 |
| June, `06` | [Black Cat](https://stocksnap.io/photo/black-cat-XS7ENHE2RP) | Lisa Fotios | CC0 1.0 |
| July, `07` | [House Cat](https://stocksnap.io/photo/house-cat-MIZQ6V1ZJU) | Ian Livesey | CC0 1.0 |
| August, `08` | [Tiger Cat](https://stocksnap.io/photo/tiger-cat-FCC20A5965) | Ryan McGuire | CC0 1.0 |
| September, `09` | [Cat Kitten](https://stocksnap.io/photo/cat-kitten-VSSELBU2ND) | Dan Gold | CC0 1.0 |
| October, `10` | [Cat Kitten](https://stocksnap.io/photo/cat-kitten-ZL0T7AGGJ9) | urbex clan | CC0 1.0 |
| November, `11` | [Animals Cats](https://stocksnap.io/photo/animals-cats-H2G3Y61IGJ) | Irene Lasus | CC0 1.0 |
| December, `12` | [Cat Christmas](https://stocksnap.io/photo/cat-christmas-QWBWVMCP7W) | Travel Photographer | CC0 1.0 |
