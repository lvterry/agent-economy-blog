# AGENTS.md

This is a zh-CN blog about AI agents and the agent economy. Posts live in [`src/content/posts/zh/`](src/content/posts/zh/) as Markdown. Keep the site single-locale and preserve the content directory layout.

## Writing style

Use Terry's [《AI 正在重新发明广告机器》](https://mp.weixin.qq.com/s/3Ay03IqUZqThVX4acB7m_A) as the reference. Apply this guidance to new posts and to existing posts the user asks to revise.

- Write the title and excerpt as one clear Chinese sentence each. Use a declarative title without a colon splice or a trailing question mark (`？` or `?`).
- Open with a concrete scene or question. Use short, direct sentences and cut filler. Follow one thread unless the topic naturally has two connected strands.
- Use short, unnumbered Chinese `##` headings for shifts in the argument.
- Give figures enough context to interpret them. Distinguish what the source reports from what it or the post infers.
- Link sparingly in the body. End with one understated sentence, followed by a single `[阅读原文](url)` link to the original.

## Content conventions

- Follow [the content schema](src/content.config.ts) and keep dates as quoted `YYYY-MM-DD` strings. When changing the schema, verify that the new field is rendered where expected.
- List only central companies or brands in `entities`, most central first. Use [canonical names](src/lib/entities.ts) and list the maker for products.
- Use the [existing topic taxonomy](src/lib/categories.ts). Map new tags to an existing topic when they fit. Ask before adding a top-level topic. The homepage sidebar and `/topics` intentionally count posts differently.
- Treat `public/llms.txt` and `public/content-api.md` as hand-curated. Edit them only on request.

## Changes and publishing

- Keep the existing Astro and vanilla CSS stack. Reuse theme variables and ask before adding `@astrojs/check` or another analytics SDK.
- Use `npm run build` as the canonical check, especially for schema, routing, or localization changes.
- Follow `.gitignore` when staging files. Vercel deploys pushes to `main` to production.
