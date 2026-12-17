<div align="center">

# Ratatouille

**A full-stack platform for a single Uzbek and European restaurant: a cinematic customer site and an admin panel that runs the restaurant, wired to the same API and database.**

[Live site](https://ratatouille-web.vercel.app) · [API docs (Swagger)](https://ratatouille-api.vercel.app/docs) · [O'zbekcha](README.uz.md)

![Home: scroll-driven hero](docs/screenshots/home-hero.webp)

</div>

## What it does

**For guests**

- Browse a menu of 25 dishes in 6 categories, with filters (popular, new, spicy, vegetarian) and a dish sheet that opens from the card.
- Order without an account, by name and phone. Order types are dine-in, pickup and delivery. Each order gets a short code and a live tracking page (`/order/<code>`).
- Request a table on an interactive floor plan. The restaurant confirms it, and the guest follows the request at `/reservation/<code>`.
- Read the blog: stories, recipes and words from the chefs.
- Use the site in four languages: Uzbek (Latin and Cyrillic), Russian and English.

**For the restaurant owner** (`/admin`, email + password, role-based)

| Section | What the owner can do |
|---|---|
| Orders | A kanban board (new → cooking → ready → delivering). It refreshes every 8 seconds. |
| Reservations | A day timeline across all tables, with confirm, seat and no-show actions. |
| Menu | Categories and dishes in 4 languages, prices, tags, availability and photo upload to Supabase Storage. |
| Floor plan | Drag tables, set seats and shape. The public floor plan updates. |
| Site content | Pick and order the homepage showcase, the taste wheel and the menu accordion, each with a live preview. |
| Blog | Posts in 4 languages: draft, scheduled or published. Also the "chefs' words" section. |
| Settings | Weekly hours (drag the bar), holidays, a "kitchen is full" pause, delivery fee and minimum, contact details. |

Nothing on the public site is hardcoded. The site reads every dish, table, post, hour and homepage section from the API, so a change in the admin panel shows up on the site.

## Screenshots

| | |
|---|---|
| ![Today's table](docs/screenshots/home-highlights.webp) | ![Taste wheel](docs/screenshots/home-taste-wheel.webp) |
| **Today's table:** a dish showcase. Plates roll in along an arc, and the card text "writes" itself. | **Taste wheel:** drag it with inertia. The dish swaps as the wheel turns. |
| ![Menu accordion](docs/screenshots/home-accordion.webp) | ![Dasturxon](docs/screenshots/home-dasturxon.webp) |
| **Menu chapters:** an image accordion with depth parallax that follows the cursor. | **Dasturxon:** set a table for a group and get a suggested spread. |
| ![Menu](docs/screenshots/menu.webp) | ![Blog](docs/screenshots/blog.webp) |
| **Menu page** | **Blog** |
| ![Admin login](docs/screenshots/admin-login.webp) | ![Admin: menu](docs/screenshots/admin-menu.webp) |
| **Admin login** | **Admin: menu management** |
| ![Admin: floor plan](docs/screenshots/admin-floor.webp) | ![Admin: site content](docs/screenshots/admin-content.webp) |
| **Admin: floor plan editor** | **Admin: homepage content with a live preview** |
| ![Admin: settings](docs/screenshots/admin-settings.webp) | |
| **Admin: settings.** Drag the hours on a 24-hour bar. | |

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | [Nuxt 4](https://nuxt.com) (Vue 3, SSR), [Nuxt UI 4](https://ui.nuxt.com), Tailwind CSS 4, `@nuxtjs/i18n` |
| Motion | [GSAP](https://gsap.com) (ScrollTrigger, Flip) and [Lenis](https://lenis.darkroom.engineering) smooth scroll. A canvas plays the scroll-driven frame sequence. |
| Backend | [NestJS 12](https://nestjs.com), REST API with Swagger at `/docs` |
| Database | [Supabase](https://supabase.com) Postgres with [Drizzle ORM](https://orm.drizzle.team) and SQL migrations, Supabase Storage for photos |
| Auth | Supabase Auth (email + password). The API verifies the JWT against Supabase's public JWKS with `jose` and checks the role (`admin` / `staff`). |
| Validation | [Zod 4](https://zod.dev) schemas in `packages/shared`, shared by the API and the frontend |
| Monorepo | pnpm workspaces and [Turborepo](https://turbo.build) |
| Quality | TypeScript strict, ESLint, Vitest (unit and e2e), Playwright for visual checks, GitHub Actions CI |
| Hosting | Vercel (two projects: web and API). A merge to `main` deploys automatically, and every PR gets preview deployments. |

## Architecture

```mermaid
flowchart LR
  subgraph Vercel
    W["apps/web<br/>Nuxt 4 SSR<br/>customer site + /admin"]
    A["apps/api<br/>NestJS REST"]
  end
  subgraph Supabase
    DB[(Postgres + RLS)]
    AU[Auth]
    ST[Storage]
  end
  S["packages/shared<br/>Zod schemas · types · i18n"]
  D["packages/db<br/>Drizzle schema · migrations"]

  W -- "public: menu, tables, content" --> A
  W -- "admin: Bearer JWT" --> A
  W -- sign in --> AU
  W -- dish photos --> ST
  A -- "verify JWT (JWKS)" --> AU
  A -- Drizzle --> DB
  S -.-> W
  S -.-> A
  D -.-> A
```

```
apps/web         Nuxt: customer site and admin panel (/admin)
apps/api         NestJS: all business logic: menu, orders, reservations, admin, blog, content
packages/db      Drizzle schema (11 tables) and SQL migrations
packages/shared  Zod schemas, TypeScript types, translations (uz, uz-Cyrl, ru, en)
docs/            Product spec (SPEC.md), plan (PLAN.md), screenshots
```

## Design decisions

- **One API for every client.** The web app holds no business logic. Prices, order totals, opening hours and table availability are all computed in NestJS, so a future bot or mobile app can reuse the same API.
- **One schema in two places.** A Zod schema in `packages/shared` validates the request in NestJS and the form in Vue. When the shape changes, the TypeScript build breaks on both sides.
- **The server re-checks every order.** The client sends only dish IDs and quantities. The API loads prices from the database, checks opening hours, the kitchen pause and the delivery minimum, and only then saves the order.
- **Small settings live in JSON rows.** Restaurant settings and homepage content are single rows (`id = 1`) of Zod-validated JSON. The API caches them for 10 seconds. If the database is unreachable, the site falls back to defaults instead of going blank.
- **Security.** Row-level security is on for every table. Secrets live only in `.env.local` and in Vercel's environment variables, never in Git. The admin role is set in the database and cannot be chosen at sign-up.
- **Honest UI.** The homepage shows no ratings or "likes" counts, because no real reviews exist yet. The showcase shows the owner's own ranking ("#1 chef's pick") instead.
- **Motion with purpose.** Every motion has an exit, respects `prefers-reduced-motion`, and does not block input. For example, a dish swap finishes cleanly before the next swap starts.

## Run locally

Requirements: Node ≥ 22, Corepack.

```bash
corepack enable
pnpm install
cp apps/api/.env.example apps/api/.env.local   # DATABASE_URL, SUPABASE_URL
cp apps/web/.env.example apps/web/.env.local   # NUXT_PUBLIC_SUPABASE_URL / _KEY
pnpm dev                                       # web: http://localhost:3000 · API: http://localhost:4000/docs
```

The API also starts with an empty `DATABASE_URL`. Database routes then answer `503`, and the site shows its fallback state.

```bash
pnpm build && pnpm lint && pnpm typecheck && pnpm test   # what CI runs
pnpm --filter @ratatouille/api test:e2e                  # API end-to-end tests
pnpm db:generate                                         # new SQL migration from packages/db/src/schema.ts
```

## Workflow

Nobody pushes to `main` directly. Each change goes through an issue, then a `feat/…` / `fix/…` / `docs/…` branch, then a PR. Every PR runs CI (build, lint, typecheck, unit and e2e tests) and gets Vercel preview deployments. After the merge, production deploys automatically.

---

<sub>Built by [@husseinrakhmat](https://github.com/husseinrakhmat) as a portfolio project. The dish photos and the hero video were generated with AI image and video models. The restaurant is fictional.</sub>
