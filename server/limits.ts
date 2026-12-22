// Shared by the form and the server, so they can't disagree about what is too long.
export const LIMITS = { text: 500, name: 60, contact: 120 }

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' })

/** Characters as a person counts them: a family emoji is one. */
export const count = (s: string) => [...graphemes.segment(s)].length

/** The second rule stops characters stacked with hundreds of accents, and keeps a note inside Discord's own limits. */
export const tooLong = (s: string, max: number) => s.length > max * 7 || (s.length > max && count(s) > max)
