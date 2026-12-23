// Shared by the server and the calendar on the wall, so they can't disagree about which month it is.

/** What GET /api/activity answers: Stockholm's date, and the contributions of every day from the first of last month up to today. */
export interface Activity { today: string; days: { date: string; total: number }[]; state: 'live' | 'stale' | 'none' }

/** The date in Stockholm, as YYYY-MM-DD. */
export const stockholm = (ms: number) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Stockholm', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ms).map(({ type, value }) => [type, value]))
  return `${p.year}-${p.month}-${p.day}`
}

/** '2027-01' to '2026-12'. */
export const monthBefore = (month: string) => { const [y, m] = month.split('-').map(Number); return new Date(Date.UTC(y, m - 2)).toISOString().slice(0, 7) }
