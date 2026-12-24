-- Web Push subscriptions (opt-in desktop alerts for new headlines).
-- Safe to run multiple times. Run in the Supabase SQL Editor.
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
-- No public/anon access: the API routes use the service role key.
