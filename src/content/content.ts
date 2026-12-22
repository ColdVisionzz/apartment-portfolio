// The one source for facts about Rustam. The text comes from CONTENT.md, word for word.

export interface Job { role: string; company: string; from: string; to: string; points: string[] }
export interface Project {
  name: string
  about: string
  worthKnowing?: string
  builtWith: string
  demo?: { url: string; note: string }
  code: { label: string; url: string }
}
export interface SkillGroup { name: string; items: string[] }

export const identity = {
  name: 'Rustam Charles Nurgushev',
  title: 'Full-Stack Software Engineer',
  city: 'Stockholm',
  linkedin: 'https://www.linkedin.com/in/rustam-nurgushev/',
}

export const summary =
  'Full-stack software engineer working in TypeScript, React and Next.js, with Java/Spring Boot, PHP and REST API experience. Currently building features for a hospitality sales platform in a customer-facing product team. Founder experience taking a product from prototype to a usable SaaS, plus a track record of automating workflows and improving system reliability.'

export const jobs: Job[] = [
  {
    role: 'Full-Stack Engineer', company: 'Proposales', from: 'Nov 2026', to: 'present',
    points: [
      'Build and improve features for existing customers of a hospitality sales and proposal platform, working in the Success team.',
      'Develop full-stack features in a serverless monorepo using TypeScript, Next.js and React, with PostgreSQL accessed through plain SQL, hosted on Vercel.',
      'Work with LLM tooling (Vercel AI SDK, MCP) and customer-facing integrations as part of a product team.',
    ],
  },
  {
    role: 'Co-founder & Frontend Engineer', company: 'GlorifyTC', from: 'May 2026', to: 'Nov 2026',
    points: [
      'Built the initial frontend architecture and core product features in React and Tailwind CSS, taking the product from early prototype to a usable SaaS.',
      'Cut friction in key user flows such as onboarding and form submission by restructuring state management and validation logic.',
      'Established frontend standards (component structure, API layer, styling patterns) that let the team add features faster.',
    ],
  },
  {
    role: 'Web & Booking System Manager', company: 'Georgisk Vinkällare', from: 'Apr 2026', to: 'Nov 2026',
    points: [
      'Maintained the restaurant website and online booking system, reducing scheduling conflicts during peak hours.',
      'Developed a backend coupon system, implementing discount logic and redemption handling for promotions.',
    ],
  },
  {
    role: 'Full-Stack Engineer', company: 'Ran Trans AB', from: 'Mar 2023', to: 'Apr 2026',
    points: [
      'Built internal logistics tools that improved route-planning efficiency by roughly 13%.',
      'Automated tracking and reporting workflows, removing 3 to 5 hours of manual work per week.',
      'Maintained and optimized full-stack applications, diagnosing and fixing recurring issues to improve stability and uptime.',
    ],
  },
]

export const education = {
  degree: { name: 'BSc, Computer and Systems Sciences', school: 'Stockholm University', from: 'Sep 2023', to: 'Jun 2026' },
  other: [
    { name: 'DSView, academic project', text: 'Led a team of 11 as Product Owner, built the Flutter frontend and integrated Spring Boot REST APIs for a course research and rating app.' },
    { name: 'TryHackMe', text: 'Top 7% globally (cybersecurity, hands-on labs)' },
  ],
}

export const projects: Project[] = [
  {
    name: 'Inbox to Draft',
    about: 'The technical case that got me hired. A hotel enquiry arrives by email, and a draft proposal is waiting moments later. The model proposes, code decides, a human sends.',
    worthKnowing: 'every value the model extracts needs an exact quote from the email, and code checks that the quote exists. Queue with retries and leases in Postgres, protection against duplicate drafts, and tests against a real database.',
    builtWith: 'Next.js, React, TypeScript, Postgres, Vercel AI SDK',
    demo: { url: 'https://proposales-technical-case-six.vercel.app/', note: "Public demo, so don't send real personal data" },
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/proposales-technical-case' },
  },
  {
    name: 'Gatekeep',
    about: 'A daily music journal for Android. Take a photo, pick four albums that sum up your day, and share it as one image.',
    worthKnowing: 'no accounts, no backend, no tracking. Everything stays on the phone, and a damaged history file is set aside instead of crashing the app.',
    builtWith: 'Expo, React Native, TypeScript',
    code: { label: 'Code and download', url: 'https://github.com/ColdVisionzz/Gatekeep' },
  },
  {
    name: 'Educational Password Tester',
    about: 'A desktop tool that shows how password testing works, with a dictionary simulator and a brute-force time estimate. It has a cinematic mode, purely because it looks good. No real cracking is performed.',
    builtWith: 'Python, PyQt6',
    code: { label: 'Code', url: 'https://github.com/ColdVisionzz/Educational-Password-Tester' },
  },
  {
    name: 'Greenlight Markdown',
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

/** Names of the things that light up, shown small at the bottom of the screen. */
export const names = {
  cv: 'CV', slot: 'Letter slot', handle: 'Door handle', light: 'Light button',
  pc: 'Computer', cereal: 'Cereal box', bookshelf: 'Bookcase', figurines: 'Figurines', tv: 'TV', diplomas: 'Diplomas', window: 'Window',
}

/** Dry lines for things that answer when clicked. */
export const lines = {
  loading: (percent: number) => `It rattles. ${Math.floor(percent)}% loaded.`,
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
