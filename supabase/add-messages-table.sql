-- Conversations between accounts, so a message sent to a poster actually
-- reaches them on any device (and raises a notification).
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- A row is one message. `to_key` and `from_key` are the lowercased names the
-- two sides show as, which is how the board matches a message to an account
-- without keeping a user table: the recipient reads every row whose to_key is
-- one of the names their account posts under.

create table if not exists messages (
  id bigserial primary key,
  from_email text not null,
  from_name text not null,
  from_key text not null,
  to_name text not null,
  to_key text not null,
  body text not null,
  item text not null default '',
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists messages_to_key_idx on messages (to_key, created_at);
create index if not exists messages_from_email_idx on messages (from_email, created_at);

alter table messages enable row level security;  -- and no policies: anon does nothing

-- Same grant story as items and profiles: a table created here is owned by
-- postgres and does not pick up the API roles' default grants.
grant select, insert, update, delete on table public.messages to service_role;
grant usage, select on sequence public.messages_id_seq to service_role;
