# Blog posts

One Markdown file per post. This file is not a post and never reaches the site.

The file name becomes the address: `my-first-post.md` is read at `/blog/my-first-post`. Small letters a to z, digits and hyphens only.

    ---
    title: The title
    date: 2026-12-31
    draft: yes
    ---
    The text starts here.

- **`draft: no`** (or `false`) publishes the post. Anything else, or no `draft` line at all, keeps it out of the build. The build says so when the line is missing or unclear.
- A published post without a title, with a date that doesn't exist or with a picture that isn't there stops the build with a message.
- Works: `#` headings, paragraphs, `*slanted*`, `**bold**`, `[links](https://example.com)`, `-` and `1.` lists, also inside each other, `` `code` `` and blocks of code between lines of three backticks. All other Markdown and all HTML is shown as it was typed.
- Links go to `https://` addresses, to other posts by name, such as `[more](my-other-post)`, or to a heading in the same post, such as `[below](#a-heading)`.
- **Pictures:** put a png, jpg or webp in this folder and write `![What it shows](picture.jpg)`. Large ones are made smaller, and hidden details, such as where a photo was taken, are removed.
