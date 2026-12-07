-- Notifications (published reports, possible matches, returned items, approved
-- claims), so the bell shows what happened to this account on any device.
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- A row belongs to the lowercased name an account posts under (`user_key`),
-- the same key the messages table uses, so no user table is needed.

create table if not exists notifications (
  id bigserial primary key,
  user_key text not null,
  user_name text not null,
  kind text not null default 'update',
  title text not null,
  body text not null default '',
  item_id bigint,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_user_key_idx on notifications (user_key, created_at desc);

alter table notifications enable row level security;  -- and no policies: anon does nothing

-- Same grant story as items, profiles and messages: a table created here is
-- owned by postgres and does not pick up the API roles' default grants.
grant select, insert, update, delete on table public.notifications to service_role;
grant usage, select on sequence public.notifications_id_seq to service_role;
