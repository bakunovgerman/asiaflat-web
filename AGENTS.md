<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# ThaiNest Web — project rules

> The two blocks above are managed by Next.js (`next dev` rewrites them). Do not delete or move them; project rules are below.

## About the project

Public catalog website for rental housing in Phuket (Russian UI, ₽/month) built on Next.js 16 (App Router, RSC, Cache Components). The backend is a Go service `fazwaz-api` in the neighboring repo `../fazwaz-backend` (loopback `127.0.0.1:8080`, no public auth). Next.js is both the frontend and the BFF: the browser only talks to same-origin `/api/*`, while the server talks to `fazwaz-api`.

## What to read before work

1. `docs/STACK.md` — locked stack, architecture, caching, constraints.
2. `docs/BACKEND_BRIEF.md` — contract, data, and backend gaps (media, web analytics, requests).
3. `openapi/fazwaz-api.yaml` — contract snapshot; `src/lib/api/schema.d.ts` — generated types.
4. `node_modules/next/dist/docs/` — **mandatory** before writing Next.js code: 16.x APIs and conventions differ from older knowledge (Cache Components, `proxy.ts` instead of `middleware.ts`, `params`/`searchParams` are promises, `PageProps`/`LayoutProps`, typed routes).

## Code search

Use the installed `ast-index` **CLI via shell** before `grep`, `glob`, or bulk file reads for code (`src/**`, `e2e/**`, `scripts/**`). The MCP server is not configured in this repo. Follow the full workflow in `.opencode/skills/ast-index/SKILL.md` (load the `ast-index` skill for code-search tasks): `ast-index explore "<query>"` for intent/areas, `search`/`symbol`/`class` with `--with-content` for known names, `outline <file>` before reading files longer than 500 lines, `usages`/`refs`/`callers`/`implementations`/`graph` for relationships. `.opencode/plugins/ast-index-freshness.ts` runs `ast-index update` via CLI before every model step, so the index stays fresh automatically; run `ast-index rebuild` only if the index is missing. Use `grep`/`glob`/whole-file reads only for Markdown/configs/plain text, regex/string literals/comments, or when `ast-index` returns nothing — never repeat a search with grep after ast-index returned results.

## Commands

```sh
npm run dev          # development (Turbopack)
npm run check        # lint + typecheck + unit tests (required before finishing a task)
npm run build        # production build; run when configs/routes/cache change
npm run deploy       # deploy to Russian VPS root@147.45.143.20 (https://asiaflat.ru)
npm run test:e2e     # Playwright (requires npx playwright install chromium)
npm run gen:api      # regenerate src/lib/api/schema.d.ts from openapi/fazwaz-api.yaml
npm run sync:api     # copy openapi.yaml from ../fazwaz-backend and regenerate types
npm run format       # Prettier
```

## Hard rules

- **Do not edit the backend or neighboring repos.** `../fazwaz-backend`, `../fazwaz-tg-bot`, `../fazwaz-parser` are read-only. Describe required changes in the report/`docs/STACK.md` instead of making them.
- **Do not deploy, commit, or push** without an explicit user request. Do not read, print, or commit secrets or `.env*` files (except `.env.example`); never log passwords/tokens.
- **The browser never talks to `fazwaz-api` directly.** No client requests to upstream and no `NEXT_PUBLIC_*` for internal URLs/secrets. Only `src/lib/api/client.ts` (`server-only`) and Route Handlers.
- **`photos[].path` (absolute `/srv/...`) never leaves the server.** Expose only `/media/{unit_id}/{idx}` in UI/JSON. `unit_id` is the single stable key for media links.
- **Never edit `src/lib/api/schema.d.ts` by hand** — only via `npm run gen:api` / `npm run sync:api`. If the contract is missing fields, do not invent them: record the gap in docs and report it to the user.
- **Do not invent request/event writes without an agreed web contract.** Existing `/clients/start`, `/events`, `/requests` require a Telegram client; do not substitute a fake `telegram_user_id`. Catalog reads (`/listings`, `/listings/{id}`, `/filters`) are allowed.
- **`manager_ids` come only from server config/environment**, never from the client request body. `submission_key` (32 hex) is generated by the server.
- New dependencies only with justification; first check whether the existing stack solves the task. Do not add TanStack Query, next-intl, state managers, etc. without need.

## Code architecture

- App Router only (`src/app`); do not use `pages/`. Pages and layouts are Server Components; use `"use client"` only on minimal leaf components.
- Catalog data: RSC functions with `'use cache'`, `cacheTag("catalog")`, `cacheLife(...)`; never cache personal data or form responses. Read dynamic APIs (`searchParams`, `params`, `cookies`, `headers`) only inside `<Suspense>`.
- Filters/sorting/pagination live in the URL (nuqs, shared parsers for server and client); parameter names match the backend: `district_id`, `subdistrict_id`, `property_type`, `bedrooms`, `price_min`, `price_max`, `sort`, `page`, `page_size`. Multi-select uses repeated params. Any filter change resets `page` to 1.
- Call `/filters` with the same filters as `/listings` (dependent facets); to clear a dimension, build the request without it.
- Forms: react-hook-form + zod (`@hookform/resolvers`), zod schemas in `src/lib/validation/` reused on client and in Route Handlers. BFF mutations are Route Handlers in `src/app/api/**/route.ts` (not Server Actions): zod validation, Origin check, rate-limit/honeypot, idempotency, no PII in logs.
- Map upstream form errors `{"error":{"code","message"}}` into UI state; `404 listing_not_found` → `notFound()`. Do not invent `null` catalog fields.
- UI: Tailwind CSS v4 + `src/components/ui` components (shadcn, Base UI, import `cn` from `"cn"`). New shadcn components: `npx shadcn@latest add <name>`. Interface text is Russian, `lang="ru"`, `ru-RU` formatting (`Intl`), prices in ₽/month. Semantic HTML, accessible names, focus, image `alt`, `next/image`.
- Feature components live in `src/components/<feature>/`, not in `src/app`. Mark server modules with `import "server-only"`.
- Check `node_modules/next/dist/docs/` before using new Next.js syntax; verify questionable places with a build.

## Tests and verification

- Vitest + Testing Library for unit/component tests (`src/**/*.test.ts(x)`), Playwright for e2e (`e2e/`). Test behavior and contracts, not implementation details. Mock the external API in tests; never hit the real `fazwaz-api` from tests.
- Definition of Done: `npm run check` is green; run `npm run build` when routes/configs/cache change; new rules/contracts are reflected in `docs/`. Do not delete tests or suppress lint rules just to get green.

## Project OpenCode agents (`.opencode/agents/`)

- `orchestrator` — primary coordinator agent: never edits files itself; breaks down the task, delegates to specialists, and runs final checks.
- `api-contract` — verifies/updates the OpenAPI snapshot and types (`npm run sync:api`), reports breaking changes; edits only `openapi/*` and `src/lib/api/*`.
- `ui-engineer` — implements pages/components in `src/app` and `src/components` following these rules.
- `test-engineer` — writes and runs tests (`src/**/*.test.*`, `tests/`, `e2e/`), never changes production code.
- `code-reviewer` / `security-reviewer` — read-only review of changes (invoke via `/review`, `/audit-security`).
- `explore` — read-only code search; `general` — fallback for tasks outside specialist scopes (`src/lib/**` except `src/lib/api`, configs, `docs/**`, `.opencode/**`).
- Commands: `/check`, `/review`, `/audit-security`, `/gen-api`, `/api-audit`.
