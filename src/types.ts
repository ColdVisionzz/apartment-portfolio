import type { Activity } from '../server/days'

export type ViewId = 'door' | 'hub' | 'pc' | 'cereal' | 'bookshelf' | 'figurines' | 'tv' | 'diplomas' | 'window' | 'calendar' | 'noticeboard'

/** Screen box in CSS pixels, or null when it is off screen. */
export type ScreenBox = { x: number; y: number; width: number; height: number }

/** Something that lights up and can be clicked. `name` is the small text at the bottom of the screen, `purpose` the softer line under it. */
export type Hotspot = { id: string; name: string; purpose?: string; meshes: string[]; /** A real link instead of an action. */ href?: string }

/** The computer's desktop, painted by the UI. The cursor is drawn by the engine, because it blinks: x, y, width and height as shares of the picture. */
export type ScreenPicture = { canvas: HTMLCanvasElement; cursor: [x: number, y: number, w: number, h: number] | null }

/** What the engine offers the UI. */
export interface Stage {
  hotspots(): Hotspot[]
  /** Where a hotspot is now, to place its invisible button. */
  box(id: string): ScreenBox | null
  highlight(id: string | null): void
  activate(id: string): void
  /** Only while something is held. Degrees. */
  turn(dx: number, dy: number): void
  resetTurn(): void
  putBack(): void
  /** Leaves a close-up or a view: close-up to its view, room view to `hub`, `hub` to `door`. */
  back(): void
  /** While a diploma is close: the next or previous one. */
  step(by: 1 | -1): void
  /** Corners of a flat mesh in CSS px, clockwise from top left as the visitor sees it. For the computer's screen. */
  corners(mesh: string): [number, number][] | null
  /** What the computer shows, at every distance. Called again when it has been painted again. */
  picture(p: ScreenPicture): void
  /** What the calendar shows. `by`: 1 lifts the page away from it, -1 lays it over the page that hangs there, 0 only swaps. */
  page(canvas: HTMLCanvasElement, by: -1 | 0 | 1): void
  /** Ends the intro at once, in `hub`. */
  skip(): void
  /** The sound switch, remembered on this device. */
  sound: { readonly on: boolean; set(on: boolean): void; /** One small sound by name. Nothing happens for a name that has none. */ play(name: string): void }
}

/** What the UI offers the engine. The engine calls these; the UI never polls. */
export interface Hud {
  /** A view or close-up has settled and its hotspots may have changed. canBack shows the back button. */
  view(id: ViewId, canBack: boolean): void
  highlight(spot: Hotspot | null): void
  held(spot: Hotspot | null): void
  /** It is on its way back to its place. */
  putting(): void
  /** A held thing was tapped, on a standing phone. */
  tapped(): void
  /** A diploma is close (its spot id), or no longer. */
  close(id: string | null): void
  /** The visitor wants to write a note for the letter slot. */
  note(): void
  /** The visitor turns the calendar's page. */
  turn(): void
  /** Contributions for the calendar, or none. Done when they are painted. */
  activity(a: Activity): Promise<void>
  /** Boxes moved, after a lean or a resize. */
  moved(): void
  /** The intro has started or ended. While it plays there are no controls, and any key calls `stage.skip()`. */
  intro(on: boolean): void
  /** One dry line of text, shown briefly where the name is. */
  say(line: string): void
}
/** src/ui/hud.ts exports this as mountHud. */
export type MountHud = (root: HTMLElement, stage: Stage) => Hud
