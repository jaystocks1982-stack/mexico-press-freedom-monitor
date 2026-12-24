-- Native device push tokens (Capacitor Android app, FCM).
-- Separate from push_subscriptions (Web Push) — keep both.
-- Safe to run multiple times. Run in the Supabase SQL Editor.
create table if not exists public.device_push_tokens (
  id          uuid primary key default gen_random_uuid(),
  token       text unique not null,
  platform    text not null default 'android' check (platform in ('android','ios')),
  lang        text not null default 'en' check (lang in ('en','es')),
  created_at  timestamptz not null default now()
);

create index if not exists device_push_tokens_lang_idx on public.device_push_tokens (lang);

alter table public.device_push_tokens enable row level security;
-- No public/anon access: the API routes use the service role key.
