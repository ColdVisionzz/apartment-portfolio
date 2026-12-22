export type ViewId = 'door' | 'hub' | 'pc' | 'cereal' | 'bookshelf' | 'figurines' | 'tv' | 'diplomas' | 'window'

/** Screen box in CSS pixels, or null when it is off screen. */
export type ScreenBox = { x: number; y: number; width: number; height: number }

/** Something that lights up and can be clicked. `name` is the small text at the bottom of the screen. */
export type Hotspot = { id: string; name: string; meshes: string[]; /** A real link instead of an action. */ href?: string }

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
  /** Leaves a close-up or a view. */
  back(): void
}

/** What the UI offers the engine. The engine calls these; the UI never polls. */
export interface Hud {
  /** A view or close-up has settled and its hotspots may have changed. canBack shows the back button. */
  view(id: ViewId, canBack: boolean): void
  highlight(spot: Hotspot | null): void
  held(spot: Hotspot | null): void
  /** Boxes moved, after a lean or a resize. */
  moved(): void
  /** One dry line of text, shown briefly where the name is. */
  say(line: string): void
}
/** src/ui/hud.ts exports this as mountHud. */
export type MountHud = (root: HTMLElement, stage: Stage) => Hud
