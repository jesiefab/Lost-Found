-- Presence ("Active now"), shared by every server instance so an account shown
-- as online really sent a heartbeat within the last minute.
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- One row per account: the board's 30 s heartbeat updates `last_seen`, and a
-- reader only counts rows newer than the one-minute window.

create table if not exists presence (
  email text primary key,
  names text[] not null default '{}',
  last_seen timestamptz not null default now()
);

create index if not exists presence_last_seen_idx on presence (last_seen);

alter table presence enable row level security;  -- and no policies: anon does nothing

grant select, insert, update, delete on table public.presence to service_role;
