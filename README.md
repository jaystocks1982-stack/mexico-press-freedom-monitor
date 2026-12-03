# Mexico Press Freedom Monitor
## Monitor de Libertad de Prensa en México

A bilingual (English / Español) public web application that aggregates, filters and
displays news about **press freedom, attacks against journalists, censorship, digital
surveillance and media safety in Mexico**. Headlines and summaries always remain in
their original published language — only the interface chrome is translated.

## Tech stack

- **Next.js 15 (App Router) + TypeScript + Tailwind CSS**
- **Supabase** — PostgreSQL (`articles`, `sources`, `alert_subscriptions`, `scrape_logs`,
  `admin_users`), Supabase Auth (single-admin email/password login), Row-Level Security
- **Scraper** — `rss-parser` + `cheerio`, direct RSS feeds only (press-freedom
  watchdogs + national/regional Mexican outlets + English-language Mexico coverage),
  so every article carries its canonical publisher URL; strict relevance classifier,
  Mexican-state tagging and incident classification
- **Icons** — `lucide-react`
- **Deployment** — Vercel-compatible serverless; `vercel.json` schedules
  `GET /api/scrape` once per day (`0 12 * * *`, Hobby-plan safe). The endpoint also
  accepts `POST` with `Authorization: Bearer <CRON_SECRET>` or an admin session.

## Project structure

```
supabase/schema.sql          # tables, indexes, RLS policies, seeded sources
src/app/                     # App Router pages & API routes
  page.tsx                   # public feed
  admin/                     # login + dashboard (Supabase Auth protected)
  api/articles/route.ts      # public filtered/paginated feed API
  api/scrape/route.ts        # GET+POST scraper (CRON_SECRET or admin session)
  api/subscribe/route.ts     # alert subscription signup
  api/admin/*                # dashboard actions (scrape, articles, sources, logs)
src/components/              # header, toggles, feed, modals, admin dashboard
src/lib/supabase/            # browser / server / admin (secret) clients
src/lib/scraper/             # feeds, fetch, normalize, relevance, tags, index
src/lib/i18n.ts              # EN/ES UI dictionary
```

## Setup

### 1. Supabase project

1. Create a project at [supabase.com](https://supabase.com).
2. In the SQL editor, run **`supabase/schema.sql`** (creates tables, indexes, RLS
   policies, the `is_admin()` function and seed RSS sources).
3. In **Authentication → Providers**, enable **Email** (email/password).
4. Create the first admin user: **Authentication → Users → Add user** (email +
   password, auto-confirm). Then promote them in the SQL editor:

   ```sql
   insert into public.admin_users (email) values ('you@example.com');
   ```

5. **Migrations for an existing database** (run in the SQL editor once):

   ```sql
   -- email alerts (Resend): frequency, verified flag, unsubscribe token,
   -- 'both' language option (combined bilingual digest), and the digest watermark table
   alter table public.alert_subscriptions add column if not exists frequency text not null default 'daily';
   alter table public.alert_subscriptions add column if not exists verified boolean not null default true;
   alter table public.alert_subscriptions add column if not exists unsubscribe_token text unique default gen_random_uuid()::text;
   alter table public.alert_subscriptions drop constraint if exists alert_subscriptions_language_check;
   alter table public.alert_subscriptions add constraint alert_subscriptions_language_check check (language in ('en','es','both'));
   ```

   (the `alert_sends` table, the public one-click-unsubscribe RLS policy, and the
   `image_url` column are created by `supabase/schema.sql`; for an existing DB also run:

   ```sql
   alter table public.articles add column if not exists image_url text;
   ```)

6. **Email alerts (Resend)**: set `RESEND_API_KEY` (and optionally
   `RESEND_FROM_EMAIL`, defaulting to `onboarding@resend.dev` until your domain is
   verified) in Vercel env vars. Subscribers get a bilingual confirmation email
   with a one-click `/api/unsubscribe?token=…` link; the daily digest is sent by
   `.github/workflows/digest.yml` at 14:00 UTC via `/api/alerts/send`.

7. In **Settings → API**, copy:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - `sb_publishable_...` key → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `sb_secret_...` key (service role) → `SUPABASE_SECRET_KEY`

### 2. Environment variables

Copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
SUPABASE_SECRET_KEY=sb_secret_...        # server-only, never shipped to the browser
CRON_SECRET=<random string>              # protects GET/POST /api/scrape
RESEND_API_KEY=                          # Phase 2 placeholder
UNSUBSCRIBE_SECRET=                      # Phase 2 placeholder
```

Generate `CRON_SECRET` e.g. with `openssl rand -hex 32`.

### 3. Run

```bash
npm install
npm run dev        # http://localhost:3000
npm run typecheck  # zero TypeScript errors
npm run build      # production build
```

### 4. Deploy to Vercel

```bash
vercel link        # add the env vars above in the Vercel dashboard
vercel --prod
```

The cron in `vercel.json` (`0 12 * * *`) calls `/api/scrape` daily with
`Authorization: Bearer $CRON_SECRET`. You can also trigger it manually:

```bash
curl -X POST https://<your-app>.vercel.app/api/scrape \
  -H "Authorization: Bearer $CRON_SECRET"
```

or from the admin dashboard (**Run scrape now** / **Ejecutar rastreo**).

## Security model (RLS)

- Public (`anon`/`authenticated`) can only `SELECT` non-hidden articles; anyone can
  `INSERT` their own alert subscription.
- Only the authenticated admin (email in `admin_users`) can write `articles`/`sources`.
- The scraper and cron routes use `SUPABASE_SECRET_KEY` (service role, server-only)
  which bypasses RLS. That key must never be referenced in client components.

## Scraper behaviour

- **Direct-feed sourcing**: only canonical RSS feeds are scraped — press-freedom
  and digital-rights organizations (Artículo 19 México, CPJ, CIMAC, R3D, A Dónde Van
  Los Desaparecidos, Knight Center), investigative outlets (Pie de Página, Quinto
  Elemento Lab, ZonaDocs, Contralínea), national outlets incl. opinion/column feeds
  (Aristegui Noticias + Opinión + Investigaciones especiales, Animal Político,
  SinEmbargo + Opinión, Proceso, El Financiero, Excélsior, 24 Horas, El Universal,
  La Jornada), regional/border papers (El Informador, Debate, Vanguardia, El Siglo
  de Torreón, Diario de Yucatán, Diario de Juárez, Diario de Xalapa, El Imparcial)
  and English-language Mexico coverage (The Guardian, Mexico News Daily). No Google
  News wrappers, so every stored URL links straight to the publisher.
- URLs are normalized (tracking params stripped) and deduplicated via a unique
  constraint; hidden articles are never re-imported.
- A strict relevance classifier requires a Mexico anchor + a press anchor + an
  incident signal (or a known watchdog), and excludes sports/entertainment noise.
- Each accepted article is auto-tagged with a Mexican state and an incident type.
- Per-source failures are isolated (timeouts, broken feeds never crash the batch);
  every run is recorded in `scrape_logs`.
