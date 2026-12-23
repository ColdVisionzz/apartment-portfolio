export type Post = { name: string; title: string; date: string; /** For the computer, already made safe. */ html: string }
/** The published posts, newest first. The build fills this in from src/content/blog/*.md, see pages() in vite.config.ts. */
export const posts: Post[] = []
