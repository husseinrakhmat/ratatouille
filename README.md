# Ratatouille — Restaurant Platform

A platform for a single restaurant: menu, table reservations, online orders (dine-in, takeaway, delivery), a kitchen display and an admin panel. One API will serve the website, a Telegram bot and a mobile app. Work in progress.

**Stack:** Nuxt 4 (Vue 3) · Nuxt UI · Tailwind CSS 4 · GSAP · NestJS · Swagger · Supabase Postgres · Drizzle ORM · Zod · Vitest · Playwright · pnpm + Turborepo · GitHub Actions · Vercel

## Status
| Stage | State |
|---|---|
| 0. Foundation: monorepo, Nuxt, NestJS, database schema, 4 languages, CI | ✅ Done |
| 1. Customer site: menu, cart, checkout, order status, reservations | 🚧 In progress (landing and blog pages built, first API endpoints in place) |
| 2–8. Admin panel, kitchen display, staff and customer login, payments, Telegram bot, Flutter app | Planned |

## What already works
- **API (NestJS):** `GET /menu`, `POST /orders`, `POST /reservations`, `GET /health`, documented with Swagger at `/docs`
- **Server-side pricing:** order totals are always computed from database prices, never trusted from the client; covered by Vitest unit tests
- **Shared validation:** Zod schemas in `packages/shared` are used by both the API and the website
- **Database:** Drizzle schema with profiles, menu categories, menu items, dining tables, reservations, orders and order items; row-level security on every table
- **4 languages:** Uzbek (Latin), Uzbek (Cyrillic), Russian, English; Cyrillic text is generated automatically from the Latin source, with tests
- **Graceful start:** with no `DATABASE_URL` the API returns 503 for database routes and the site shows an empty menu, so the project runs right after cloning
- **CI:** every pull request runs build, lint, typecheck, unit tests and API end-to-end tests

## Project structure
```
apps/web         Nuxt: customer site, later admin and kitchen display
apps/api         NestJS: all business logic (web, bot and mobile use this API)
packages/db      Drizzle schema + SQL migrations
packages/shared  Zod schemas, types, translations
docs/            SPEC.md, PLAN.md, design notes
```

## Run locally
```bash
corepack enable                                  # enables the pnpm version from package.json
pnpm install
cp apps/api/.env.example apps/api/.env.local     # set DATABASE_URL
cp apps/web/.env.example apps/web/.env.local
pnpm dev                                         # web: http://localhost:3000, API docs: http://localhost:4000/docs
```

Database changes:
```bash
pnpm db:generate   # create a new SQL migration from packages/db/src/schema.ts
pnpm db:migrate    # apply it
```

## Workflow
No direct pushes to `main`. Every change goes issue → `feat/…`, `fix/…` or `chore/…` branch → pull request with green CI → merge → automatic Vercel deploy. Secrets live only in `.env.local` and Vercel environment variables.

## Screenshots
<!-- TODO: add a screenshot of the landing page -->

## What I learned
Designing an API-first monorepo where one backend serves several clients, sharing validation between frontend and backend, and running a team-style PR + CI workflow on a solo project.
