# Rustam's Apartment

Rustam's portfolio as a first-person point and click scene. You stand outside the door of an apartment in a Swedish concrete housing block, and the objects you find are his work. Point at something to light it up and click to look closer. The cereal box, the books and the figurines can be picked up, turned and read.

The jobs are books, the projects are figurines, and the skills are diplomas on the wall. The TV plays, the window follows the time and weather in Stockholm, and the calendar counts his contributions on GitHub. The computer holds a greeting, the CV and a blog.

## Run it
Needs Node 20.19 or later.

```sh
npm install
npm run dev
```

Open the address Vite prints. `/#hub`, `/#tv` and so on go straight to a view, and `/cv` is the whole CV as plain HTML without JavaScript.

Blog posts are Markdown files in `src/content/blog/`. How to write one is in [its README](src/content/blog/README.md). A post is published only with `draft: no`.

| Command | What it does |
| --- | --- |
| `npm run build` | Type check and build to `dist/` |
| `npm start` | Serve the build and the API on port 4173. Settings are in `.env.example` |
| `npm test` | Build and run the Playwright tests. Run `npx playwright install chromium firefox` once first |
| `npm run shots` | Screenshots of every view, into `shots/` |
| `npm run audio` | Make the music and the small sounds in `public/audio/` again. A recording in `assets-raw/audio/` takes the place of the one with its name |
| `npm run textures` | Rebuild the textures from `assets-src/textures/` |
| `npm run print` | Rebuild the printed artwork, also after a change to `greeting.txt` or `jobs.ts` in `src/content/`. Needs the fonts listed in `ASSETS.md` |
| `npm run cats` | Print the calendar's photographs again, small and in few colours |

## Stack
- TypeScript, Vite and plain Three.js
- A small Hono server for the weather, the contributions and notes through the letter slot
- Models made in Blender, exported as glTF. Sources and build scripts are in `assets-src/blender/`
- Playwright for tests and screenshots, sharp for textures

The room is drawn at low resolution and scaled up with dithering. The object in your hand is drawn at full resolution, so its small print can be read. So are the computer's screen, the calendar and the noticeboard when you stand in front of them.

## Credits
- **Photo textures:** [Poly Haven](https://polyhaven.com), CC0: Oak Veneer 01, Linoleum Brown, Painted Plaster Wall, Terrazzo Tiles, Ceiling Interior and Plastered Wall 04.
- **Fonts:** Barlow Condensed, Titan One, Paytone One, Courier Prime, VT323, Besley, Archivo, EB Garamond and Gelasio, all under the SIL Open Font License 1.1.
- **Sounds:** recordings by Joseph Sardin, [BigSoundBank](https://bigsoundbank.com), CC0.

Models, wallpaper and printed artwork were made for this project. The brands on them are invented, except the Proposales logo and the seal of Stockholm University, which belong to their owners. Weather data by [Open-Meteo](https://open-meteo.com), CC BY 4.0. Links for every asset are in [ASSETS.md](ASSETS.md).
