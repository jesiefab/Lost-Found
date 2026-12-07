-- Public profile pictures and bios, so other visitors can see them.
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- Optional: without this table the board still shows a poster's picture and
-- bio from its own memory, but a restart forgets them.
--
-- The name is the one a post shows as (lowercased), which is how a post is
-- matched to its poster's profile.

create table if not exists profiles (
  name text primary key,
  bio text not null default '',
  avatar text not null default '',
  updated_at timestamptz not null default now()
);

alter table profiles enable row level security;  -- and no policies: anon does nothing

-- Same grant story as items: a table created here is owned by postgres and does
-- not pick up the API roles' default grants, so the service role needs them
-- spelled out. RLS with no policies still keeps the anon key out.
grant select, insert, update, delete on table public.profiles to service_role;
