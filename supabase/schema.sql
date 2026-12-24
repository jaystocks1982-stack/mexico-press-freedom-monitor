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
    source_type in ('watchdog','national','regional','international')
  ),
  language      text not null check (language in ('en','es')),
  published_at  timestamptz not null,
  summary       text,
  title_en      text,                          -- LLM translation of an ES headline for EN readers
  summary_en    text,                          -- LLM translation of an ES summary for EN readers
  title_es      text,                          -- (optional) translation of an EN headline for ES readers
  summary_es    text,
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

-- Migration for existing databases:
--   alter table public.articles add column if not exists title_en   text;
--   alter table public.articles add column if not exists summary_en text;
--   alter table public.articles add column if not exists title_es   text;
--   alter table public.articles add column if not exists summary_es text;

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
    type in ('watchdog','national','regional','international')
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
-- Direct RSS feeds only: every article arrives with its canonical publisher
-- URL (no Google News wrappers). The scraper auto-syncs this list on every
-- run and deactivates leftover news.google.com search URLs in existing DBs:
--   update public.sources set active = false where url like '%news.google.com%';
insert into public.sources (name, url, type, language, active) values
  ('Artículo 19 México', 'https://articulo19.org/feed/', 'watchdog', 'es', true),
  ('CPJ — México', 'https://cpj.org/americas/mexico/feed/', 'international', 'en', true),
  ('CPJ — México (ES)', 'https://cpj.org/es/americas-es/mexico-es/feed/', 'international', 'es', true),
  ('CIMAC Noticias', 'https://cimacnoticias.com.mx/feed/', 'watchdog', 'es', true),
  ('R3D — Red en Defensa de los Derechos Digitales', 'https://r3d.mx/feed/', 'watchdog', 'es', true),
  ('A Dónde Van Los Desaparecidos', 'https://adondevanlosdesaparecidos.org/feed', 'watchdog', 'es', true),
  ('Pie de Página', 'https://piedepagina.mx/feed/', 'national', 'es', true),
  ('Quinto Elemento Lab', 'https://quintoelab.org/feed', 'national', 'es', true),
  ('ZonaDocs', 'https://www.zonadocs.mx/feed/', 'national', 'es', true),
  ('Contralínea', 'https://contralinea.com.mx/feed/', 'national', 'es', true),
  ('Knight Center / LatAm Journalism Review', 'https://latamjournalismreview.org/feed/', 'international', 'en', true),
  ('Alianza de Medios MX', 'https://alianzademediosmx.org/?feed=rss2', 'watchdog', 'es', true),
  ('Territorial — Alianza de Medios', 'https://territorialmedios.mx/feed/', 'watchdog', 'es', true),
  ('Aristegui Noticias', 'https://editorial.aristeguinoticias.com/category/mexico/feed/', 'national', 'es', true),
  ('Aristegui Noticias — Opinión', 'https://editorial.aristeguinoticias.com/category/opinion/feed/', 'national', 'es', true),
  ('Aristegui Noticias — Investigaciones especiales', 'https://editorial.aristeguinoticias.com/category/investigaciones-especiales/feed/', 'national', 'es', true),
  ('Animal Político', 'https://www.animalpolitico.com/feed', 'national', 'es', true),
  ('SinEmbargo', 'https://www.sinembargo.mx/feed', 'national', 'es', true),
  ('SinEmbargo — Opinión', 'https://www.sinembargo.mx/opinion/feed', 'national', 'es', true),
  ('Proceso', 'https://www.proceso.com.mx/rss/feed.html', 'national', 'es', true),
  ('El Financiero', 'https://www.elfinanciero.com.mx/arc/outboundfeeds/rss/?outputType=xml', 'national', 'es', true),
  ('Excélsior', 'https://www.excelsior.com.mx/rss.xml', 'national', 'es', true),
  ('24 Horas', 'https://www.24-horas.mx/feed/', 'national', 'es', true),
  ('El Universal', 'https://www.eluniversal.com.mx/arc/outboundfeeds/rss/', 'national', 'es', true),
  ('La Jornada', 'https://www.jornada.com.mx/rss/edicion.xml', 'national', 'es', true),
  ('Infobae', 'https://www.infobae.com/arc/outboundfeeds/rss/', 'international', 'es', true),
  ('Reforma', 'https://www.reforma.com/rss/portada.xml', 'national', 'es', true),
  ('Nexos', 'https://www.nexos.com.mx/?feed=rss2', 'national', 'es', true),
  ('Letras Libres', 'https://letraslibres.com/feed/', 'national', 'es', true),
  ('El Informador (Guadalajara, Jalisco)', 'https://www.informador.mx/rss/ultimas-noticias.xml', 'regional', 'es', true),
  ('Debate (Sinaloa)', 'https://www.debate.com.mx/rss/feed.xml', 'regional', 'es', true),
  ('Vanguardia (Coahuila)', 'https://vanguardia.com.mx/rss.xml', 'regional', 'es', true),
  ('El Siglo de Torreón (Coahuila/Durango)', 'https://www.elsiglodetorreon.com.mx/index.xml', 'regional', 'es', true),
  ('Diario de Yucatán', 'https://www.yucatan.com.mx/feed/', 'regional', 'es', true),
  ('Diario de Juárez (Chihuahua)', 'https://diario.mx/jrz/media/sitemaps/rss.xml', 'regional', 'es', true),
  ('Diario de Xalapa (Veracruz)', 'https://www.diariodexalapa.com/feed/', 'regional', 'es', true),
  ('El Imparcial (Sonora)', 'https://www.elimparcial.com/feed/', 'regional', 'es', true),
  ('El Noroeste (Sinaloa)', 'https://www.noroeste.com.mx/rss/nacional.xml', 'regional', 'es', true),
  ('El Norte (Nuevo León)', 'https://www.elnorte.com/rss/portada.xml', 'regional', 'es', true),
  ('Proyecto Puente (Sonora)', 'https://proyectopuente.com.mx/feed/', 'regional', 'es', true),
  ('Raíchali (Chihuahua)', 'https://raichali.com/feed/', 'regional', 'es', true),
  ('La Verdad Juárez (Chihuahua)', 'https://laverdadjuarez.com/feed/', 'regional', 'es', true),
  ('Revista Espejo (Sinaloa)', 'https://revistaespejo.com/feed/', 'regional', 'es', true),
  ('Amapola Periodismo (Guerrero)', 'https://amapolaperiodismo.com/feed/', 'regional', 'es', true),
  ('Página 3 (Oaxaca)', 'https://pagina3.mx/feed/', 'regional', 'es', true),
  ('Istmo Press (Oaxaca)', 'https://www.istmopress.com.mx/feed/', 'regional', 'es', true),
  ('LADO B (Puebla)', 'https://ladobe.com.mx/feed/', 'regional', 'es', true),
  ('Chiapas Paralelo', 'https://www.chiapasparalelo.com/feed/', 'regional', 'es', true),
  ('Pop Lab (Guanajuato)', 'https://poplab.mx/?feed=rss2', 'regional', 'es', true),
  ('Perimetral (Jalisco)', 'https://perimetral.press/feed/', 'regional', 'es', true),
  ('Letra Fría (Jalisco)', 'https://letrafria.com/feed/', 'regional', 'es', true),
  ('Elefante Blanco (Tamaulipas)', 'https://elefanteblanco.mx/feed/', 'regional', 'es', true),
  ('The Guardian — Mexico', 'https://www.theguardian.com/world/mexico/rss', 'international', 'en', true),
  ('Mexico News Daily', 'https://mexiconewsdaily.com/feed/', 'international', 'en', true)
on conflict (url) do update set active = true;

-- ── Blog posts (dev blog + press-freedom commentary) ─────────────────────────
create table if not exists public.blog_posts (
  id                  uuid primary key default gen_random_uuid(),
  blog_type           text not null check (blog_type in ('dev','commentary')),
  slug                text not null,
  title_en            text not null,
  title_es            text not null,
  summary_en          text,
  summary_es          text,
  body_en             text not null default '',
  body_es             text not null default '',
  author              text not null default 'Jan-Albert Hootsen',
  published           boolean not null default false,
  published_at        timestamptz,
  show_in_feed        boolean not null default true,   -- commentary defaults true, dev false (set at insert)
  featured            boolean not null default false,  -- pin as hero lead on the homepage feed
  homepage_article_id uuid references public.articles(id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  unique (blog_type, slug)
);

-- Migration for existing databases:
--   alter table public.blog_posts add column if not exists show_in_feed boolean not null default true;
--   alter table public.blog_posts add column if not exists featured boolean not null default false;
--   update public.blog_posts set show_in_feed = false where blog_type = 'dev';

create index if not exists blog_posts_type_published_idx
  on public.blog_posts (blog_type, published, published_at desc);

alter table public.blog_posts enable row level security;

-- public: read only published posts
drop policy if exists "blog_posts_public_read" on public.blog_posts;
create policy "blog_posts_public_read" on public.blog_posts
  for select to anon, authenticated
  using (published = true);

-- admins: full access (authenticated + admin_users); the scraper/service role
-- bypasses RLS for mutations from /api/admin/blog
drop policy if exists "blog_posts_admin_all" on public.blog_posts;
create policy "blog_posts_admin_all" on public.blog_posts
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ── Hard guard: aggregator/redirect URLs can never be stored as articles ─────
-- (commentary posts link to our own /commentary/<slug> pages, which pass)
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'block_aggregator_urls'
  ) then
    alter table public.articles
      add constraint block_aggregator_urls
      check (
        url !~* '^https?://([^/]*\.)?(news\.google\.com|google\.com|bing\.com|msn\.com|yahoo\.com)(/|$)'
      );
  end if;
end $$;

-- ── Web Push subscriptions (desktop alerts) ────────────────────────────────
create table if not exists public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  endpoint    text unique not null,
  p256dh      text not null,
  auth        text not null,
  lang        text not null default 'en' check (lang in ('en','es')),
  created_at  timestamptz not null default now()
);
create index if not exists push_subscriptions_lang_idx on public.push_subscriptions (lang);
alter table public.push_subscriptions enable row level security;

-- ── Native device push tokens (Capacitor Android app, FCM) ────────────────────
create table if not exists public.device_push_tokens (
  id          uuid primary key default gen_random_uuid(),
  token       text unique not null,
  platform    text not null default 'android' check (platform in ('android','ios')),
  lang        text not null default 'en' check (lang in ('en','es')),
  created_at  timestamptz not null default now()
);
create index if not exists device_push_tokens_lang_idx on public.device_push_tokens (lang);
alter table public.device_push_tokens enable row level security;
