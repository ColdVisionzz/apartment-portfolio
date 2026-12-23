const date = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d)).toISOString().slice(0, 10)

/** Easter Sunday as [month, day], by the Gregorian rule (Meeus, Jones and Butcher). */
function easter(y: number): [number, number] {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114
  return [Math.floor(n / 31), n % 31 + 1]
}

/** The first Saturday from a day on. */
const saturday = (y: number, m: number, d: number) => d + 6 - new Date(Date.UTC(y, m - 1, d)).getUTCDay()

/** Every day a Swedish calendar prints red though it may not be a Sunday, as YYYY-MM-DD: the public holidays, and the eves of Christmas, Midsummer and New Year. */
export function holidays(y: number): Set<string> {
  const [m, d] = easter(y), midsummer = saturday(y, 6, 20)
  return new Set([
    date(y, 1, 1), date(y, 1, 6), date(y, m, d - 2), date(y, m, d), date(y, m, d + 1), date(y, 5, 1), date(y, m, d + 39), date(y, m, d + 49), date(y, 6, 6),
    date(y, 6, midsummer - 1), date(y, 6, midsummer), date(y, 10, saturday(y, 10, 31)), date(y, 12, 24), date(y, 12, 25), date(y, 12, 26), date(y, 12, 31),
  ])
}
