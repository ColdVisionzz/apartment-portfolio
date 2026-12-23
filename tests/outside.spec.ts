import { expect, test } from '@playwright/test'
import { BAY, BLOCKS, FLOOR, measure, OPENINGS, span } from '../scripts/outside'

test('every house outside is made of whole modules, and no window touches the edge of its own', () => {
  for (const b of BLOCKS) {
    const { bays, w, h } = measure(b)
    expect(Number.isInteger(bays)).toBe(true); expect(w).toBeCloseTo(bays * BAY); expect(h).toBeCloseTo(b.floors * FLOOR)
    expect(b.floors).toBeGreaterThanOrEqual(6); expect(b.floors).toBeLessThanOrEqual(9)
    expect(Number.isInteger(b.floors)).toBe(true)
    expect(b.unit).toMatch(/^[WBS]+$/)
  }
  for (const [x0, y0, x1, y1] of Object.values(OPENINGS).flat()) { expect(Math.min(x0, y0, BAY - x1, FLOOR - y1)).toBeGreaterThanOrEqual(.1); expect(x1 > x0 && y1 > y0).toBe(true) }
})

test('no house hides part of the windows of one further away', () => {
  const near = [...BLOCKS].sort((a, b) => a.z - b.z)
  near.forEach((a, i) => near.slice(i + 1).forEach(b => {
    const [l, r] = span(a), [fl, fr] = span(b, 0)
    expect(r <= fl || l >= fr, `${a.seed} in front of ${b.seed}`).toBe(true)
  }))
})
