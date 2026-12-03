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
- **Scraper** — `rss-parser` + `cheerio` (Google News redirect resolution), hybrid
  sourcing: targeted Google News RSS queries (ES/EN) + direct watchdog/outlet feeds,
  with a strict relevance classifier, Mexican-state tagging and incident classification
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
src/lib/scraper/             # feeds, fetch, googleNews, normalize, relevance, tags, index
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
   -- article thumbnails (scraper degrades gracefully if this is missing)
   alter table public.articles add column if not exists image_url text;

   -- deactivate bot-blocked direct feeds (the scraper re-adds site-scoped
   -- Google News replacements automatically on the next run)
   update public.sources set active = false where url in (
     'https://www.animalpolitico.com/feed/','https://www.proceso.com.mx/feed/',
     'https://www.jornada.com.mx/rss/ultimas.xml','https://www.sinembargo.mx/feed/',
     'https://www.eluniversal.com.mx/rss/notashome.xml','https://riodoce.com/feed/',
     'https://zetatijuana.com/feed/','https://aristeguinoticias.com/feed/',
     'https://rsf.org/en/feed','https://www.propuestacivica.org.mx/feed/');
   ```

6. In **Settings → API**, copy:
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

- **Hybrid sourcing**: ~25 Google News RSS queries (Spanish `hl=es-419&gl=MX` and
  English `hl=en-US&gl=US`, incl. a regional sweep over high-risk states) + direct
  RSS feeds (Artículo 19, Propuesta Cívica, CIMAC, CPJ, RSF, Animal Político, Proceso,
  Aristegui, SinEmbargo, La Jornada, El Universal, RíoDoce, Zeta).
- Google News redirect links are resolved to canonical publisher URLs (cheerio),
  falling back to the RSS link when blocked.
- URLs are normalized (tracking params stripped) and deduplicated via a unique
  constraint; hidden articles are never re-imported.
- A strict relevance classifier requires a Mexico anchor + a press anchor + an
  incident signal (or a known watchdog), and excludes sports/entertainment noise.
- Each accepted article is auto-tagged with a Mexican state and an incident type.
- Per-source failures are isolated (timeouts, broken feeds never crash the batch);
  every run is recorded in `scrape_logs`.
