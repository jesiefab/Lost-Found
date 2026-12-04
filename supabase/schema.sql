-- Lost & Found Board — the only table.
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- RLS is enabled with NO policies on purpose: the anon key can read nothing.
-- Every read and write goes through the Next.js route handlers, which hold the
-- service role key in Vercel's environment variables only.

create table if not exists items (
  id bigserial primary key,
  kind text not null check (kind in ('lost', 'found')),
  title text not null,
  description text not null default '',
  category text not null default 'other',
  location text not null default '',
  date_iso date not null,
  status text not null default 'open' check (status in ('open', 'claimed', 'returned')),
  reporter text not null default '',
  tags jsonb not null default '[]'::jsonb,
  owner_token text not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

alter table items enable row level security;  -- and no policies: anon does nothing

create index if not exists items_date_idx on items (date_iso desc);
create index if not exists items_sample_idx on items (is_sample);

-- A table created here is owned by postgres and does not pick up the API
-- roles' default grants, so the service role needs them spelled out: without
-- this the route handlers get 42501 "permission denied for table items".
-- RLS no policies still keeps the anon key out.
grant usage, select on all sequences in schema public to service_role;
grant select, insert, update, delete on table public.items to service_role;

-- PostgREST exposes tables and functions, never raw statements, so setval
-- needs a wrapper to be reachable from `bun run seed`: that script writes the
-- fixture with its own ids, which leaves items_id_seq at 1 and makes the
-- browser's next insert collide with row 1 (23505). The seed calls this
-- through /rest/v1/rpc/set_items_sequence once its rows are in.
--
-- SECURITY DEFINER because only the table's owner may call setval; execute is
-- then granted to the service role alone, like the table.
create or replace function public.set_items_sequence()
returns bigint
language sql
security definer
set search_path = public
as $$
  select setval(
    pg_get_serial_sequence('public.items', 'id'),
    coalesce(max(id), 0) + 1,
    false
  ) from public.items;
$$;

revoke all on function public.set_items_sequence() from public, anon, authenticated;
grant execute on function public.set_items_sequence() to service_role;
