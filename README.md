# Apartment portfolio

Rustam's portfolio as a first-person point and click scene. You stand outside the door of an apartment in a Swedish concrete housing block, and the objects you find are his work. Point at something to light it up, click to look closer, and pick up the cereal box to turn it and read the back.

This is work in progress. The front door, the cereal box and the plain CV page are finished. The rest of the room is still to come.

## Run it
Needs Node 20.19 or later.

```sh
npm install
npm run dev
```

Open the address Vite prints. `/#door` and `/#cereal` go straight to a view, and `/cv` is the whole CV as plain HTML without JavaScript.

| Command | What it does |
| --- | --- |
| `npm run build` | Type check and build to `dist/` |
| `npm test` | Build and run the Playwright tests. Run `npx playwright install chromium` once first |
| `npm run shots` | Screenshots of every view, into `shots/` |
| `npm run textures` | Rebuild the textures from `assets-src/textures/` |
| `npm run print` | Rebuild the printed artwork. Needs the fonts listed in `ASSETS.md` |

## Stack
- TypeScript, Vite and plain Three.js
- Models made in Blender, exported as glTF. Sources and build scripts are in `assets-src/blender/`
- Playwright for tests and screenshots, sharp for textures

The room is drawn at low resolution and scaled up with dithering. The object in your hand is drawn at full resolution, so its small print can be read.

## Credits
- **Photo textures:** [Poly Haven](https://polyhaven.com), CC0: Oak Veneer 01, Linoleum Brown, Painted Plaster Wall, Terrazzo Tiles, Ceiling Interior and Plastered Wall 04.
- **Fonts:** Barlow Condensed, Titan One, Paytone One and Courier Prime, all under the SIL Open Font License 1.1.

Models, wallpaper and printed artwork were made for this project. The brands on them are invented. Links for every asset are in [ASSETS.md](ASSETS.md).
