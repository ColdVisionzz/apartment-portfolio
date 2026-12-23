/** The numbers 0 to n - 1 in a new order that doesn't begin with `not`. */
export function shuffled(n: number, not = -1): number[] {
  const all = Array.from({ length: n }, (_, i) => i), swap = (a: number, b: number) => { [all[a], all[b]] = [all[b], all[a]] }
  for (let i = n - 1; i > 0; i--) swap(i, Math.floor(Math.random() * (i + 1)))
  if (all[0] === not && n > 1) swap(0, 1 + Math.floor(Math.random() * (n - 1)))
  return all
}
