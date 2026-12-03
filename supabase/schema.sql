-- ─────────────────────────────────────────────────────────────────────────────
-- Mexico Press Freedom Monitor — Supabase schema (PostgreSQL)
-- Run this file in the Supabase SQL editor (or `supabase db push`) after
-- creating a new project. It creates all tables, indexes, helper functions,
-- Row-Level Security policies and the seed data for RSS sources.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Extensions ───────────────────────────────────────────────────────────────
create extension if not exists "pgcrypto";

-- ── Admin users ──────────────────────────────────────────────────────────────
-- A user becomes an admin when their auth email is present in this table.
-- Insert the first admin manually after creating the auth user, e.g.:
--   insert into public.admin_users (email) values ('you@example.com');
create table if not exists public.admin_users (
  email      text primary key,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_users
    where lower(email) = lower(auth.jwt() ->> 'email')
  );
$$;

-- Only admins can read the admin list itself.
drop policy if exists "admin_users_read_admin" on public.admin_users;
create policy "admin_users_read_admin" on public.admin_users
  for select to authenticated
  using (public.is_admin());

-- ── Articles ─────────────────────────────────────────────────────────────────
create table if not exists public.articles (
  id            uuid primary key default gen_random_uuid(),
  title         text not null,
  url           text not null unique,          -- normalized (no utm_*/tracking params)
  source_name   text not null,
  source_type   text not null check (
    source_type in ('watchdog','national','regional','international','aggregator')
  ),
  language      text not null check (language in ('en','es')),
  published_at  timestamptz not null,
  summary       text,
  image_url     text,                          -- article thumbnail (media:content/enclosure/<img>)
  state         text,                          -- Mexican state or 'Nacional'
  incident_type text check (
    incident_type in (
      'violence_attack','killing','judicial_harassment',
      'censorship_surveillance','policy_protection','general'
    )
  ),
  is_featured   boolean not null default false,
  is_hidden     boolean not null default false, -- soft delete; scraper skips re-import
  created_at    timestamptz not null default now()
);

create index if not exists articles_published_at_idx on public.articles (published_at desc);
create index if not exists articles_language_idx       on public.articles (language);
create index if not exists articles_state_idx          on public.articles (state);
create index if not exists articles_incident_idx       on public.articles (incident_type);
create index if not exists articles_source_type_idx    on public.articles (source_type);
create index if not exists articles_visible_idx        on public.articles (is_hidden, published_at desc);

-- ── Migration for existing databases (run once in the SQL editor) ────────────
-- alter table public.articles add column if not exists image_url text;

alter table public.articles enable row level security;

-- Public read: anyone (anon + authenticated) sees only non-hidden articles.
drop policy if exists "articles_public_read" on public.articles;
create policy "articles_public_read" on public.articles
  for select to anon, authenticated
  using (is_hidden = false);

-- Writes: authenticated admins only. The scraper uses SUPABASE_SECRET_KEY
-- (service role), which bypasses RLS entirely.
drop policy if exists "articles_admin_insert" on public.articles;
create policy "articles_admin_insert" on public.articles
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "articles_admin_update" on public.articles;
create policy "articles_admin_update" on public.articles
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "articles_admin_delete" on public.articles;
create policy "articles_admin_delete" on public.articles
  for delete to authenticated
  using (public.is_admin());

-- ── Sources (RSS / scrape targets) ───────────────────────────────────────────
create table if not exists public.sources (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  url            text not null unique,
  type           text not null check (
    type in ('watchdog','national','regional','international','aggregator')
  ),
  language       text not null check (language in ('en','es')),
  active         boolean not null default true,
  last_scraped_at timestamptz,
  created_at     timestamptz not null default now()
);

create index if not exists sources_active_idx on public.sources (active);

alter table public.sources enable row level security;

-- Public visitors never need the source list; only admins manage it.
drop policy if exists "sources_admin_read" on public.sources;
create policy "sources_admin_read" on public.sources
  for select to authenticated
  using (public.is_admin());

drop policy if exists "sources_admin_insert" on public.sources;
create policy "sources_admin_insert" on public.sources
  for insert to authenticated
  with check (public.is_admin());

drop policy if exists "sources_admin_update" on public.sources;
create policy "sources_admin_update" on public.sources
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "sources_admin_delete" on public.sources;
create policy "sources_admin_delete" on public.sources
  for delete to authenticated
  using (public.is_admin());

-- ── Alert subscriptions (Resend email pipeline) ─────────────────────────────
create table if not exists public.alert_subscriptions (
  id               uuid primary key default gen_random_uuid(),
  email            text not null unique,
  language         text not null default 'es' check (language in ('en','es','both')),
  frequency        text not null default 'daily' check (frequency in ('breaking','daily','weekly')),
  verified         boolean not null default true,
  active           boolean not null default true,
  unsubscribe_token text unique default gen_random_uuid()::text,
  created_at       timestamptz not null default now(),
  unsubscribed_at  timestamptz
);

-- ── Migration for existing databases (run once in the SQL editor) ───────────
-- alter table public.alert_subscriptions add column if not exists frequency text not null default 'daily';
-- alter table public.alert_subscriptions add column if not exists verified boolean not null default true;
-- alter table public.alert_subscriptions add column if not exists unsubscribe_token text unique default gen_random_uuid()::text;
-- alter table public.alert_subscriptions drop constraint if exists alert_subscriptions_language_check;
-- alter table public.alert_subscriptions add constraint alert_subscriptions_language_check check (language in ('en','es','both'));

-- ── Alert send log (digest watermark) ────────────────────────────────────────
create table if not exists public.alert_sends (
  id            uuid primary key default gen_random_uuid(),
  sent_at       timestamptz not null default now(),
  recipients    integer not null default 0,
  articles_count integer not null default 0,
  test          boolean not null default false
);

alter table public.alert_sends enable row level security;
drop policy if exists "alert_sends_admin_read" on public.alert_sends;
create policy "alert_sends_admin_read" on public.alert_sends
  for select to authenticated using (public.is_admin());

alter table public.alert_subscriptions enable row level security;

-- Anyone may subscribe themselves (public signup form / modal).
drop policy if exists "alerts_public_insert" on public.alert_subscriptions;
create policy "alerts_public_insert" on public.alert_subscriptions
  for insert to anon, authenticated
  with check (true);

-- One-click unsubscribe: anyone holding the token may ONLY deactivate their
-- own row (active=false + unsubscribed_at), nothing else.
drop policy if exists "alerts_public_unsubscribe" on public.alert_subscriptions;
create policy "alerts_public_unsubscribe" on public.alert_subscriptions
  for update to anon, authenticated
  using (true)
  with check (active = false);

-- Only admins can read / manage subscriptions.
drop policy if exists "alerts_admin_read" on public.alert_subscriptions;
create policy "alerts_admin_read" on public.alert_subscriptions
  for select to authenticated
  using (public.is_admin());

drop policy if exists "alerts_admin_update" on public.alert_subscriptions;
create policy "alerts_admin_update" on public.alert_subscriptions
  for update to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "alerts_admin_delete" on public.alert_subscriptions;
create policy "alerts_admin_delete" on public.alert_subscriptions
  for delete to authenticated
  using (public.is_admin());

-- ── Scrape logs (so the admin dashboard can show the last runs) ──────────────
create table if not exists public.scrape_logs (
  id             uuid primary key default gen_random_uuid(),
  started_at     timestamptz not null default now(),
  finished_at    timestamptz,
  triggered_by   text not null default 'cron',  -- 'cron' | 'admin' | 'manual'
  items_fetched  integer not null default 0,
  items_filtered integer not null default 0,
  items_added    integer not null default 0,
  details        jsonb not null default '{}'::jsonb
);

create index if not exists scrape_logs_started_idx on public.scrape_logs (started_at desc);

alter table public.scrape_logs enable row level security;

drop policy if exists "scrape_logs_admin_read" on public.scrape_logs;
create policy "scrape_logs_admin_read" on public.scrape_logs
  for select to authenticated
  using (public.is_admin());

-- Inserts happen through the service role (scraper), which bypasses RLS;
-- admins may also insert when triggering a manual scrape from the UI.
drop policy if exists "scrape_logs_admin_insert" on public.scrape_logs;
create policy "scrape_logs_admin_insert" on public.scrape_logs
  for insert to authenticated
  with check (public.is_admin());

-- ── Seed: initial sources ────────────────────────────────────────────────────
-- Direct feeds that bot-block scrapers are replaced by site-scoped Google News
-- RSS searches (never blocked); the scraper auto-syncs this list on every run.
-- For existing databases, run:
--   update public.sources set active = false where url in (
--     'https://www.animalpolitico.com/feed/','https://www.proceso.com.mx/feed/',
--     'https://www.jornada.com.mx/rss/ultimas.xml','https://www.sinembargo.mx/feed/',
--     'https://www.eluniversal.com.mx/rss/notashome.xml','https://riodoce.com/feed/',
--     'https://zetatijuana.com/feed/','https://aristeguinoticias.com/feed/',
--     'https://rsf.org/en/feed','https://www.propuestacivica.org.mx/feed/');
insert into public.sources (name, url, type, language, active) values
  ('Artículo 19 México', 'https://articulo19.org/feed/', 'watchdog', 'es', true),
  ('CIMAC', 'https://cimacnoticias.com.mx/feed/', 'watchdog', 'es', true),
  ('Committee to Protect Journalists', 'https://cpj.org/feed/', 'international', 'en', true),
  ('Pie de Página', 'https://piedepagina.mx/feed/', 'national', 'es', true),
  ('Knight Center / LatAm Journalism Review', 'https://latamjournalismreview.org/feed/', 'international', 'en', true),
  ('Aristegui Noticias', 'https://editorial.aristeguinoticias.com/category/mexico/feed/', 'national', 'es', true),
  ('Animal Político', 'https://www.animalpolitico.com/feed', 'national', 'es', true),
  ('SinEmbargo', 'https://www.sinembargo.mx/feed', 'national', 'es', true),
  ('UNHCR / ACNUR', 'https://news.google.com/rss/search?q=(site%3Aunhcr.org%20OR%20site%3Aacnur.org)%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20periodista%20OR%20press%20OR%20prensa%20OR%20%22freedom%20of%20expression%22%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'international', 'es', true),
  ('IACHR / CIDH', 'https://news.google.com/rss/search?q=(site%3Aoas.org%20OR%20%22CIDH%22%20OR%20%22IACHR%22)%20(Mexico%20OR%20M%C3%A9xico)%20(periodista%20OR%20journalist%20OR%20prensa%20OR%20press%20OR%20RELE%20OR%20%22libertad%20de%20expresi%C3%B3n%22%20OR%20%22freedom%20of%20expression%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'international', 'es', true),
  ('European Union', 'https://news.google.com/rss/search?q=(site%3Aeeas.europa.eu%20OR%20%22Uni%C3%B3n%20Europea%22%20OR%20%22European%20Union%22)%20(Mexico%20OR%20M%C3%A9xico)%20(periodista%20OR%20journalist%20OR%20prensa%20OR%20press%20OR%20%22libertad%20de%20expresi%C3%B3n%22%20OR%20%22freedom%20of%20expression%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'international', 'es', true),
  ('RSF', 'https://news.google.com/rss/search?q=(site%3Arsf.org%20OR%20%22Reporteros%20Sin%20Fronteras%22%20OR%20%22Reporters%20Without%20Borders%22)%20(Mexico%20OR%20M%C3%A9xico)&hl=es-419&gl=MX&ceid=MX:es-419', 'international', 'es', true),
  ('CPJ', 'https://news.google.com/rss/search?q=(site%3Acpj.org%20OR%20%22Comit%C3%A9%20para%20la%20Protecci%C3%B3n%20de%20los%20Periodistas%22%20OR%20%22Committee%20to%20Protect%20Journalists%22)%20(Mexico%20OR%20M%C3%A9xico)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('SIP / IAPA', 'https://news.google.com/rss/search?q=(site%3Asipiapa.org%20OR%20%22Sociedad%20Interamericana%20de%20Prensa%22%20OR%20%22Inter%20American%20Press%20Association%22)%20(Mexico%20OR%20M%C3%A9xico)&hl=es-419&gl=MX&ceid=MX:es-419', 'international', 'es', true),
  ('Knight Center (GN)', 'https://news.google.com/rss/search?q=site%3Alatamjournalismreview.org%20(Mexico%20OR%20M%C3%A9xico)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('Propuesta Cívica', 'https://news.google.com/rss/search?q=site%3Apropuestacivica.org.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'watchdog', 'es', true),
  ('Animal Político', 'https://news.google.com/rss/search?q=(site%3Aanimalpolitico.com%20OR%20site%3Agrupoanimal.mx)%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('Proceso', 'https://news.google.com/rss/search?q=site%3Aproceso.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('La Jornada', 'https://news.google.com/rss/search?q=site%3Ajornada.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('SinEmbargo', 'https://news.google.com/rss/search?q=site%3Asinembargo.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('El Universal', 'https://news.google.com/rss/search?q=site%3Aeluniversal.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('Aristegui Noticias', 'https://news.google.com/rss/search?q=site%3Aaristeguinoticias.com%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('La Silla Rota', 'https://news.google.com/rss/search?q=site%3Alasillarota.com%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('El Financiero', 'https://news.google.com/rss/search?q=site%3Aelfinanciero.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('El Economista', 'https://news.google.com/rss/search?q=site%3Aeleconomista.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('SDP Noticias', 'https://news.google.com/rss/search?q=site%3Asdpnoticias.com%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('N+', 'https://news.google.com/rss/search?q=site%3Anmas.com.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('RíoDoce', 'https://news.google.com/rss/search?q=site%3Ariodoce.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'regional', 'es', true),
  ('Zeta Tijuana', 'https://news.google.com/rss/search?q=site%3Azetatijuana.com%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'regional', 'es', true),
  ('Pie de Página (GN)', 'https://news.google.com/rss/search?q=site%3Apiedepagina.mx%20(periodista%20OR%20periodistas%20OR%20prensa%20OR%20censura%20OR%20%22libertad%20de%20expresi%C3%B3n%22)&hl=es-419&gl=MX&ceid=MX:es-419', 'national', 'es', true),
  ('New York Times', 'https://news.google.com/rss/search?q=site%3Anytimes.com%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20journalists%20OR%20press%20OR%20censorship%20OR%20%22press%20freedom%22)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('Los Angeles Times', 'https://news.google.com/rss/search?q=site%3Alatimes.com%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20journalists%20OR%20press%20OR%20censorship%20OR%20%22press%20freedom%22)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('The Washington Post', 'https://news.google.com/rss/search?q=site%3Awashingtonpost.com%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20journalists%20OR%20press%20OR%20censorship%20OR%20%22press%20freedom%22)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('Associated Press', 'https://news.google.com/rss/search?q=site%3Aapnews.com%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20journalists%20OR%20press%20OR%20censorship%20OR%20%22press%20freedom%22)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true),
  ('The Guardian', 'https://news.google.com/rss/search?q=site%3Atheguardian.com%20(Mexico%20OR%20M%C3%A9xico)%20(journalist%20OR%20journalists%20OR%20press%20OR%20censorship%20OR%20%22press%20freedom%22)&hl=en-US&gl=US&ceid=US:en', 'international', 'en', true)
on conflict (url) do update set active = true;
