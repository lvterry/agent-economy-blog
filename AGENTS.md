# AGENTS.md

This is a blog about AI agents and the agent economy. Posts live in [`src/content/posts/zh/`](src/content/posts/zh/) as Markdown. Keep the site single-locale and preserve the content directory layout.

## Writing style

If user asks you to write or publish an article, make sure it follows the [writing style](docs/styles.md).

## Content conventions

- Follow [the content schema](src/content.config.ts) and keep dates as quoted `YYYY-MM-DD` strings. When changing the schema, verify that the new field is rendered where expected.
- List only central companies or brands in `entities`, most central first. Use [canonical names](src/lib/entities.ts) and list the maker for products.
- Use the [existing topic taxonomy](src/lib/categories.ts). Map new tags to an existing topic when they fit. Ask before adding a top-level topic. The homepage sidebar and `/topics` intentionally count posts differently.
- Treat `public/llms.txt` and `public/content-api.md` as hand-curated. Edit them only on request.

## Changes and publishing

- Keep the existing Astro and vanilla CSS stack. Reuse theme variables and ask before adding `@astrojs/check` or another analytics SDK.
- Use `npm run build` as the canonical check, especially for schema, routing, or localization changes.
- Follow `.gitignore` when staging files. Vercel deploys pushes to `main` to production.
