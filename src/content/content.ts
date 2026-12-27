// The one source for facts about Rustam, next to jobs.ts and greeting.txt. The text comes from CONTENT.md, word for word.

import { jobs } from './jobs.ts'

/** The figurines by name, left to right on the shelf: newest to oldest, always. Everything that belongs to one of them, from its model to its colour, goes by `figurine_` and its name. */
export const TOYS = ['door', 'player', 'suitcase', 'bouncer', 'padlock', 'light'] as const
export type Toy = typeof TOYS[number]

export interface Project {
  /** Its figurine. */
  toy: Toy
  name: string
  /** What it is, in two or three words. */
  what: string
  about: string
  worthKnowing?: string
  builtWith: string
  demo?: { url: string; note: string }
  code: { label: string; url: string }
  /** Left out of the printed CV, which is one full page. */
  notOnPaper?: true
}
export interface SkillGroup { name: string; items: string[] }

export const identity = {
  name: 'Rustam Charles Nurgushev',
  /** What people type into a search engine. */
  short: 'Rustam Nurgushev',
  title: 'Full-Stack Software Engineer',
  city: 'Stockholm',
  linkedin: 'https://www.linkedin.com/in/rustam-nurgushev/',
  github: 'https://github.com/ColdVisionzz',
}

export const summary =
  'Full-stack software engineer working in TypeScript, React and Next.js, with Java/Spring Boot, PHP and REST API experience. Currently building features for a hospitality sales platform in a customer-facing product team. Founder experience taking a product from prototype to a usable SaaS, plus a track record of automating workflows and improving system reliability.'

export const education = {
  degree: { name: 'BSc, Computer and Systems Sciences', school: 'Stockholm University', from: 'Sep 2023', to: 'Jun 2026' },
  other: [
    { name: 'DSView, academic project', text: 'Led a team of 11 as Product Owner, built the Flutter frontend and integrated Spring Boot REST APIs for a course research and rating app.' },
    { name: 'TryHackMe', text: 'Top 7% globally (cybersecurity, hands-on labs)' },
    { name: 'TryHackMe certificates', text: 'Pre Security (June 2025) and Cyber Security 101 (August 2025)' },
  ],
}

/** Newest to oldest, in the order of `TOYS`: on /cv, in every other CV and along the shelf. */
export const projects: Project[] = [
  {
    toy: 'door', name: "Rustam's Apartment", what: 'This Website', notOnPaper: true,
    about: 'The place you are standing in. A portfolio built as an apartment, modelled in Blender and drawn at low resolution in your browser. I directed it, and a team of AI agents did most of the building.',
    worthKnowing: 'the window follows the real time and weather in Stockholm, the calendar counts my GitHub contributions, and a note through the letter slot really reaches me. The whole story is in the blog on the computer.',
    builtWith: 'TypeScript, Three.js, Vite, Blender, Hono, Playwright',
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/apartment-portfolio' },
  },
  {
    toy: 'player', name: 'Niche Music Streamer', what: 'Self-Hosted Music Player',
    about: 'A music player for my own collection, running on my own server. I wanted to stream my music from anywhere and share it with a few friends, in an interface I actually enjoy using.',
    worthKnowing: 'the whole app takes its colours from the album cover that is playing, with contrast checks so the text stays readable. Navidrome handles the library, and a small service of my own keeps listening history, ratings and album requests.',
    builtWith: 'React, TypeScript, Vite, Node.js, Navidrome, Caddy, Docker',
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/niche-music-streamer' },
  },
  {
    toy: 'suitcase', name: 'Inbox to Draft', what: 'Email to Proposal',
    about: 'The technical case that got me hired. A hotel enquiry arrives by email, and a draft proposal is waiting moments later. The model proposes, code decides, a human sends.',
    worthKnowing: 'every value the model extracts needs an exact quote from the email, and code checks that the quote exists. Queue with retries and leases in Postgres, protection against duplicate drafts, and tests against a real database.',
    builtWith: 'Next.js, React, TypeScript, Postgres, Vercel AI SDK',
    demo: { url: 'https://proposales-technical-case-six.vercel.app/', note: "Public demo, so don't send real personal data" },
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/proposales-technical-case' },
  },
  {
    toy: 'bouncer', name: 'Gatekeep', what: 'Music Journal App',
    about: 'A daily music journal for Android. Take a photo, pick four albums that sum up your day, and share it as one image.',
    worthKnowing: 'no accounts, no backend, no tracking. Everything stays on the phone, and a damaged history file is set aside instead of crashing the app.',
    builtWith: 'Expo, React Native, TypeScript',
    code: { label: 'Code and download', url: 'https://github.com/ColdVisionzz/Gatekeep' },
  },
  {
    toy: 'padlock', name: 'Educational Password Tester', what: 'Security Teaching Tool',
    about: 'A desktop tool that shows how password testing works, with a dictionary simulator and a brute-force time estimate. It has a cinematic mode, purely because it looks good. No real cracking is performed.',
    builtWith: 'Python, PyQt6',
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/Educational-Password-Tester' },
  },
  {
    toy: 'light', name: 'Greenlight Markdown', what: 'Terminal Markdown Editor',
    about: 'A Markdown editor that lives in the terminal, with linked notes, a graph view with simulated physics, and seven colour themes.',
    builtWith: 'Python, curses',
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/Greenlight-MD' },
  },
]

export const skills: SkillGroup[] = [
  { name: 'Frontend', items: ['React', 'Next.js', 'TypeScript', 'JavaScript (ES6+)', 'HTML5', 'CSS3', 'Tailwind CSS', 'Vue.js', 'responsive design', 'UI/UX', 'component architecture', 'state management'] },
  { name: 'Backend', items: ['Node.js', 'Java', 'Spring Boot', 'PHP', 'Python', 'C#', 'REST APIs', 'SQL', 'PostgreSQL', 'Supabase', 'serverless', 'MVC'] },
  { name: 'Mobile', items: ['Flutter', 'Dart', 'cross-platform development'] },
  { name: 'Tools and practices', items: ['Git', 'Vercel', 'Figma', 'n8n', 'Agile/Scrum', 'CI/CD basics', 'UNIX/Linux', 'REST API integration', 'workflow automation'] },
  { name: 'Additional', items: ['LLM integration (Vercel AI SDK, MCP)', 'C++', 'PyQt6', 'product ownership', 'cybersecurity fundamentals (OWASP, secure coding)'] },
]

/** The wall, frame_1 to frame_9. `line` is the dry remark at the bottom. */
export const institute = 'Institutet för Diverse'
export interface Diploma { institute?: string; title: string; items: string[]; line?: string }
export const diplomas: Diploma[] = [
  { institute, title: 'Frontend', items: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'Vue.js'], line: 'Has moved the button, and moved it back.' },
  { institute, title: 'Backend', items: ['Node.js', 'Java', 'Spring Boot', 'PHP', 'Python', 'C#', 'PostgreSQL', 'Supabase', 'REST APIs'], line: 'Has read the logs.' },
  { institute, title: 'Mobile', items: ['Flutter', 'Dart', 'cross-platform development'], line: 'Has turned the phone sideways.' },
  { institute, title: 'LLM integration', items: ['Vercel AI SDK', 'MCP', 'workflow automation with n8n'], line: 'Has checked the output.' },
  { institute, title: 'Tools and practices', items: ['Git', 'Vercel', 'Figma', 'CI/CD basics', 'UNIX/Linux', 'Agile/Scrum'], line: 'Has attended the meeting.' },
  { title: 'BSc, Computer and Systems Sciences', items: ['Examensbevis', 'Degree Certificate', 'Degree of Bachelor of Science', 'Main Field of Study: Computer and Systems Sciences', identity.name.replace(' Charles', ''), 'Stockholms universitet', 'Stockholm den 2 oktober 2026', 'Stockholm 2 October 2026'] },
  { title: 'TryHackMe', items: ['Top 7% globally', 'Hands-on cybersecurity labs'] },
  { title: 'Pre Security', items: ['TryHackMe', 'Certificate of completion', identity.name, '17 June 2025'] },
  { title: 'Cyber Security 101', items: ['TryHackMe', 'Certificate of completion', identity.name, '27 August 2025'] },
]

/** '2023 to 2026', or '2026' when it all happened in one. */
const years = ({ from, to }: { from: string; to: string }) => { const [a, b] = [from, to].map(s => s.split(' ').at(-1)!); return a === b ? a : `${a} to ${b}` }

/** book_1 .. book_4 and so on, numbered from 1 as in the models. */
const numbered = <P extends string, N extends string>(prefix: P, _: N, list: string[]) =>
  Object.fromEntries(list.map((name, i) => [`${prefix}_${i + 1}`, name])) as Record<`${P}_${N}`, string>

const toys = (say: (p: Project) => string) => Object.fromEntries(projects.map(p => [`figurine_${p.toy}`, say(p)])) as Record<`figurine_${Toy}`, string>

/** Names of the things that light up, shown small at the bottom of the screen. */
export const names = {
  cv: 'Paper', slot: 'Letter Slot', handle: 'Door', light: 'Light', noticeboard: 'Noticeboard', ad: 'Newspaper Ad', note: 'Write a note',
  pc: 'Computer', cereal: 'Cereal Box', bookshelf: 'Bookshelf', figurines: 'Figurines', tv: 'TV', diplomas: 'Diplomas', window: 'Window', calendar: 'Calendar',
  page: 'Turn the page', page_back: 'Turn back',
  button_up: 'Channel up', button_down: 'Channel down',
  ...numbered('book', '' as '1' | '2' | '3' | '4', jobs.map(j => j.company)),
  ...toys(p => p.name),
  ...numbered('frame', '' as '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9', diplomas.map(d => d.title)),
}

/** What each thing is for: the second line, in parentheses. A diploma, a button on the TV, the calendar's page and the note have none. */
export const purposes: Partial<Record<keyof typeof names, string>> = {
  cv: '(CV)', slot: '(Leave a Note)', handle: '(Come In)', light: '(On and Off)', noticeboard: '(How This Works)', ad: '(Plain CV)',
  pc: '(About Me, CV and Blog)', cereal: '(How I Work)', bookshelf: '(Experience)', figurines: '(Projects)', tv: '(Personal Art)', diplomas: '(Skills and Education)', window: '(Stockholm Right Now)', calendar: '(GitHub Activity)',
  ...numbered('book', '' as '1' | '2' | '3' | '4', jobs.map(j => `(${years(j)})`)),
  ...toys(p => `(${p.what})`),
}
/** Both lines in one, for screen readers. */
export const label = (id: string) => [names[id as keyof typeof names], purposes[id as keyof typeof names]].filter(Boolean).join(' ')

/** Dry lines for things that never light up, but answer a click. */
export const lines = {
  turn: 'Tap to read, drag to turn',
  loading: (percent: number) => `It rattles. ${Math.floor(percent)}% loaded.`,
  radiator: "It's warm. That's all it does.",
  curtains: 'They came with the place.',
  chair: "It goes up. It doesn't go down.",
  mug: "Yesterday's.",
  vhs: 'No label. No player.',
  strip: 'It has always done that.',
  floor: 'Easy to clean. Apparently.',
}

export const cereal = {
  title: 'How to prepare a feature',
  steps: [
    { title: 'Choose your quest.', text: 'You own the scope, the trade-offs and the final call. Agents bring findings and a recommendation. You approve, change or reject it.' },
    { title: 'Scout before you build.', text: 'Send agents through the ticket, the codebase and past decisions. Question their plan until only the smallest change that solves the problem survives.' },
    { title: 'Split the party.', text: 'One agent plans, one builds, one reviews. Each gets its own session and isolated branch, with a written handover so nothing is lost on the way.' },
    { title: 'Take small steps.', text: 'Commit locally, one checked step at a time. Nothing is pushed without your permission. In dangerous territory, write the failing tests first and have a second agent check every step.' },
    { title: 'Summon a stranger.', text: 'A fresh agent that never saw the code being written tries to break it. For critical changes, demand proof: run old and new code on the same inputs and compare.' },
    { title: 'Return to the village.', text: 'Teammates review the pull request before it merges. Record the decisions and lessons in your knowledge base, so the next party starts wiser.' },
  ],
  story: {
    title: 'The Curse of Next Friday',
    text: 'A model was told that “next Friday” means the Friday of the following week. It kept choosing this Friday anyway. A short-notice check in the code flagged the draft for a human. Moral: don’t argue with a model. Write a check.',
    source: '(From the Inbox to Draft test set.)',
  },
  side: [
    { title: 'Ingredients', text: 'context, tests, coffee.' },
    { title: 'Allergy warning', text: 'may contain confident nonsense.' },
    { title: 'Serving suggestion', text: 'one human per bowl.' },
  ],
}

/** What hangs on the noticeboard, for screen readers. The prints are `ad.webp`, a finished picture from Rustam, and `flyer.html` and `noticeboard.html` in `assets-src/print/`. */
export const notes = [
  'An advertisement torn out of a newspaper: In a hurry? Grab my CV. CV has a red ring round it. Full-stack engineer, Stockholm. House-trained. Works well with agents and people. One page, no stairs. Press here.',
  'New here? Press things. Stand still for a second and they light up.',
  'Tvättstugan. Almost every slot is taken by the third floor. Someone has added: Vad tvättar ni?',
  'En pizzakartong är inte glas. Inte färgat. Inte ofärgat. / En som sorterar. Underneath, in another pen: Vilken pizza?',
  'Katt borta. Grå. Lyssnar inte. Har aldrig gjort.',
  'Rör & Diverse i Norden. Vattnet stängs av på tisdag. Eller onsdag. Vi beklagar.',
]
