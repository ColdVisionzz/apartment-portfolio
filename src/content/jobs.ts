// Everything the four job books say. Rustam: swap in your own stories here, then run `npm run print` to print the covers again.
// `points` is the full text, shown by "Read" and on /cv. `back` is the short form printed on the back cover; keep each line under about 110 letters.
// Newest first, as on /cv. The books on the shelf stand the other way round, oldest to the left (`SHELF` below). Keep four of them.

export interface Job { role: string; company: string; from: string; to: string; points: string[]; back: string[] }

export const jobs: Job[] = [
  {
    role: 'Full-Stack Engineer', company: 'Proposales', from: 'Nov 2026', to: 'present',
    points: [
      'Build and improve features for existing customers of a hospitality sales and proposal platform, working in the Success team.',
      'Develop full-stack features in a serverless monorepo using TypeScript, Next.js and React, with PostgreSQL accessed through plain SQL, hosted on Vercel.',
      'Work with LLM tooling (Vercel AI SDK, MCP) and customer-facing integrations as part of a product team.',
    ],
    back: [
      'Builds and improves features for existing customers of a hospitality sales and proposal platform.',
      'Full-stack features in TypeScript, Next.js and React, with PostgreSQL through plain SQL, hosted on Vercel.',
      'LLM tooling (Vercel AI SDK, MCP) and customer-facing integrations.',
    ],
  },
  {
    role: 'Co-founder & Frontend Engineer', company: 'GlorifyTC', from: 'May 2026', to: 'Nov 2026',
    points: [
      'Built the initial frontend architecture and core product features in React and Tailwind CSS, taking the product from early prototype to a usable SaaS.',
      'Cut friction in key user flows such as onboarding and form submission by restructuring state management and validation logic.',
      'Established frontend standards (component structure, API layer, styling patterns) that let the team add features faster.',
    ],
    back: [
      'Built the initial frontend architecture and core features in React and Tailwind CSS.',
      'Cut friction in onboarding and form submission.',
      'Established frontend standards that let the team add features faster.',
    ],
  },
  {
    role: 'Web & Booking System Manager', company: 'Georgisk Vinkällare', from: 'Apr 2026', to: 'Nov 2026',
    points: [
      'Maintained the restaurant website and online booking system, reducing scheduling conflicts during peak hours.',
      'Developed a backend coupon system, implementing discount logic and redemption handling for promotions.',
    ],
    back: [
      'Maintained the restaurant website and online booking system, reducing scheduling conflicts during peak hours.',
      'Developed a backend coupon system with discount logic and redemption handling.',
    ],
  },
  {
    role: 'Full-Stack Engineer', company: 'Ran Trans AB', from: 'Mar 2023', to: 'Apr 2026',
    points: [
      'Built internal logistics tools that improved route-planning efficiency by roughly 13%.',
      'Automated tracking and reporting workflows, removing 3 to 5 hours of manual work per week.',
      'Maintained and optimized full-stack applications, diagnosing and fixing recurring issues to improve stability and uptime.',
    ],
    back: [
      'Built internal logistics tools that improved route-planning efficiency by roughly 13%.',
      'Automated tracking and reporting, removing 3 to 5 hours of manual work per week.',
      'Maintained full-stack applications, fixing recurring issues to improve stability and uptime.',
    ],
  },
]

/** The number of the job in each gap on the shelf, from left to right: in order of time. The books keep the numbers of `jobs`, which their print follows. */
export const SHELF = jobs.map((_, i) => jobs.length - i)
