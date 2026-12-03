# AGENTS.md

Guidance for AI coding agents working in this repo. Keep this file in sync with reality — if you change a convention below, update this file in the same commit.

## What this is

A Chinese-language ([zh-CN](src/layouts/Layout.astro)) static blog about AI agents and the agent economy, built with **Astro 7** and deployed to Vercel. Content is authored as Markdown in [src/content/posts/zh/](src/content/posts/zh/) and rendered through Astro Content Collections, loaded with the `glob` loader in [src/content.config.ts](src/content.config.ts). The `@astrojs/mdx` integration is installed but no `.mdx` content exists — the collection globs only `**/*.md`.

The site was previously bilingual (zh/en). The English locale was removed; do not reintroduce `/en/` routes, `en/` content folders, or per-locale label maps unless the user explicitly asks. Existing `locale` props that are always `"zh"` are legacy seams left for incremental cleanup — don't add new ones.

## Commands

```bash
npm install          # install
npm run dev          # astro dev server (localhost:4321)
npm run build        # astro build + pagefind index (postbuild)
npm run preview      # serve ./dist
npx playwright test  # e2e tests in tests/
```

`npm run build` is the canonical correctness check — it runs Zod schema validation on all content frontmatter and fails on broken references. Run it before committing changes to content schemas, routing, or i18n.

There is no separate typecheck script; `astro build` is sufficient. `@astrojs/check` is not installed — don't add it without asking.

## Layout

```
astro.config.mjs           # site URL, mdx + sitemap integrations
vercel.json                # build/output config
playwright.config.js       # e2e config (starts `npm run dev` on :4321)
src/
  content.config.ts        # Zod schemas for the posts / about collections
  content/
    posts/zh/*.md          # blog posts (slug/id = filename)
    about/zh.md            # single about page
  pages/                   # Astro routes — all zh, no locale prefix
    index.astro            # → HomePage component
    blog/[slug].astro      # → PostPage component
    blog/index.astro       # same HomePage feed, at /blog
    topics/[slug].astro    # → TopicPage component
    topics/[slug]/rss.xml.js
    topics/index.astro     # → TopicIndexPage (bubble chart)
    archive.astro, about.astro, companies.astro
    posts.json.js          # client-side feed data — see "Home feed"
    rss.xml.js, 404.astro
  components/
    pages/*.astro          # page-level components (one per route family)
    BlogPost.astro         # post card
    EntityTags.astro       # entity pills
    SearchPopup.astro      # in-memory search over the posts collection
  layouts/Layout.astro     # site shell — header, nav, footer, SEO meta, theme
  lib/categories.ts        # topic taxonomy: tag → category mapping, bubble layout
  lib/entities.ts          # canonical entity names + aliases
  data/companies.ts        # static data for /companies
  data/model-releases.ts   # dated model releases for /models
  i18n/
    ui.ts                  # translation strings (zh only)
    utils.ts               # useTranslations(lang)
  utils/postCommitDates.js # git-log lookup for "first committed" dates
tests/*.spec.js            # Playwright e2e (search, topics, UI)
public/                    # static assets, llms.txt, content-api.md
```

## Content authoring

### Post frontmatter ([src/content.config.ts](src/content.config.ts))

```yaml
---
title: "..."           # required
excerpt: "..."         # required — shown on cards + meta description
date: "YYYY-MM-DD"     # required, string (not Date)
tags: ["..."]          # required, drives topic mapping
entities: ["..."]      # optional — companies/brands the story is about
category: "..."        # optional, takes priority over tag-derived category
source: "..."          # required — original publication name
---
```

Zod strips unknown frontmatter keys silently, so a typo or stale field won't fail the build. Verify schema changes by running `npm run build` and checking that the field actually appears where you expect.

The `about` collection uses the same loader/schema shape with `title`, `date`, `source`, and optional `tags` — no `excerpt`, no `entities`.

### Entities

`entities` lists the companies / brands a post is genuinely about (usually 1–4, most central first), not every name it mentions in passing. They render as small grey pills on homepage feed items, archive/topic cards, and under the date on the post page ([EntityTags.astro](src/components/EntityTags.astro)). They are plain labels, not links — there are no entity pages.

Use the canonical name from [src/lib/entities.ts](src/lib/entities.ts): the Chinese common name where Chinese media has a standard one (英伟达, 谷歌, 微软, 苹果, 亚马逊, 华为, 阿里巴巴, 腾讯, 字节跳动, 甲骨文…), otherwise the brand's own name and casing (OpenAI, Anthropic, DeepSeek, Meta, xAI). Products fold into their maker (Claude → Anthropic, Gemini → 谷歌, Qwen → 阿里巴巴, AWS → 亚马逊). `normalizeEntities` maps known aliases at render time, but write canonical names in frontmatter; add an alias to `entityAliases` when a new company has common variants. Omit the field when no company is central.

### Writing style

Posts should read like Terry's WeChat essays (canonical example: [《AI 正在重新发明广告机器》](https://mp.weixin.qq.com/s/3Ay03IqUZqThVX4acB7m_A)), **not** like a dense news digest that stacks facts and links. Apply this when drafting or publishing any new post; do **not** rewrite existing posts to match.

- **Precise, plain, concise wording.** This is the core requirement. Prefer short, direct sentences; cut filler and hedging that sounds like AI prose ("值得注意的是", "这意味着", stacked abstractions). Say what happened and why it matters in as few words as needed.
- **Scene opening.** Start from a concrete situation or question the reader can picture — a search query, a product moment, a constraint someone hit — not a press-release lead ("X announced Y today").
- **Dual-track thesis (optional).** Only when the topic naturally has a pair (two companies, two approaches, two halves of one change). Then set both tracks early and keep returning to how they relate. Do **not** force a dual-track structure onto a single-thread story.
- **Short unnumbered section titles.** Break the body with brief `##` headings in Chinese. No `1. 2. 3.`, no long abstract titles. Headings name a shift in the argument, not a news beat.
- **Numbers with caveats.** Cite figures with what they do and don't prove (time window, what else moved, what the source claimed vs. what you inferred). Prefer one well-qualified number over a bare stats dump.
- **Fewer stacked citation links.** Don't pile inline links to every announcement, HN thread, and docs page. One primary source is enough in the body when needed; the post **must** still end with a single `[阅读原文](url)` pointing at the original.
- **Quiet one-sentence ending.** Close with one understated sentence that lands the change — not a slogan, not a "这意味着…" wrap-up paragraph, not a call to action.

Title and excerpt stay one fluent Chinese sentence each (no colon-spliced "Topic: detail" titles). Use declarative titles and do not end them with a question mark (`？` or `?`). `entities`, tags, and category rules above are unchanged.

### Topics

Topics are derived from `tags` via [src/lib/categories.ts](src/lib/categories.ts):

- `categoryMap` maps each topic key (e.g. `"AI 智能体"`) to the tag strings that belong to it.
- `getCategories(tags, category)` returns the post's topics; `category` frontmatter overrides tag inference.
- `getPrimaryTopicSlug(tags, category)` collapses that to the post's single primary category, as a topic slug.
- `topics[]` defines slug, label, description, color for `/topics/*` routes.

The homepage sidebar and [src/pages/posts.json.js](src/pages/posts.json.js) both bucket posts with `getPrimaryTopicSlug`, so a sidebar count can never disagree with the posts that clicking it renders. Those buckets partition the archive by frontmatter `category`, whereas `/topics` matches on tags and reads higher for the same label — that gap is intentional, not a bug to reconcile.

When adding a post with a new tag, decide whether the tag belongs to an existing topic in `categoryMap`. If it does, add it there. Don't create a new top-level topic without asking — it ripples through the bubble chart, RSS, and filter pills.

## Conventions

- **Language:** all user-facing strings are zh-CN. Don't add English copy to components — even as a fallback. Translation strings live in [src/i18n/ui.ts](src/i18n/ui.ts).
- **Paths:** site is single-locale, so use plain paths (`/blog/${slug}`, `/topics`). Don't reintroduce a `getLocalizedPath` helper.
- **Styling:** vanilla CSS in `<style>` blocks inside each `.astro` file. No CSS framework, no preprocessor. Theme variables (`--color-*`, `--font-*`) are defined in [src/layouts/Layout.astro](src/layouts/Layout.astro); reuse them rather than hardcoding colors.
- **Dark mode:** toggled via `data-theme` attribute on `<html>`, persisted to `localStorage`. Variables are redefined under `[data-theme="dark"]` in Layout.
- **Client JS:** plain `<script>` tags in Astro files. No bundler-level client framework. Keep it minimal and inline.
- **Search:** Pagefind indexes `dist/` post-build. The search UI ([SearchPopup.astro](src/components/SearchPopup.astro)) builds its own in-memory index from `getCollection('posts')` — it does not currently use pagefind's runtime. Don't conflate the two without checking.
- **Dates:** `data.date` is a string and is sorted lexically — keep the `YYYY-MM-DD` format strict. `postCommitDates.js` (`getPubDate`) derives a separate "first published" date from `git log`, used by the site and per-topic RSS feeds.

## When making changes

- **Schema changes** ([src/content.config.ts](src/content.config.ts)): run `npm run build` to catch frontmatter that doesn't match. Don't add a schema field unless a template actually reads it — orphaned fields rot.
- **Adding routes:** put the page component in `src/components/pages/` and the route wrapper in `src/pages/`. The wrappers stay thin (just `<Layout><FooPage /></Layout>`).
- **Topic taxonomy changes:** update `categoryMap` AND the `topics[]` array in [src/lib/categories.ts](src/lib/categories.ts). Both feed different parts of the UI.
- **SEO / meta:** centralized in [src/layouts/Layout.astro](src/layouts/Layout.astro). Per-page `<title>`, `<description>`, OG image come through `Layout` props.
- **Home feed:** [HomePage.astro](src/components/pages/HomePage.astro) (used by both `/` and `/blog`) renders the first `PAGE_SIZE` (30) posts server-side and pages/filters the rest client-side from `/posts.json`, with the active category in `?category=`. Its category sidebar only exists at `min-width: 1240px` — that literal is the `--wide-width` token, and the grid width there is derived so the feed column stays flush with the 820px (`--max-width`) header.
- **Don't commit:** `.DS_Store`, `dist/`, `node_modules/`, `tmp/`, `.claude/`, `test-results/`, `playwright-report/`, anything under `.astro/`. The `.gitignore` is authoritative; if you see one of these in `git status`, fix the ignore rather than committing.

## Out of scope / do not touch unprompted

- Re-adding the English locale.
- Switching CSS to Tailwind / a framework.
- Adding analytics SDKs beyond `@vercel/analytics` already in `package.json`.
- Editing `public/llms.txt` and `public/content-api.md` without the user asking — they're hand-curated indexes, not auto-generated.
- Restructuring `src/content/` directory layout — Astro Content Collections key off these paths.

## Deployment

Vercel auto-deploys `main` via the config in [vercel.json](vercel.json). Build command is `npm ci && npm run build`, output is `dist/`. No environment variables required.
