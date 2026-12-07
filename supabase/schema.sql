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
  -- An https URL or a data URL (a photo resized in the browser).
  image text not null default '',
  owner_token text not null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);

alter table items enable row level security;  -- and no policies: anon does nothing

-- Boards created before the photo option existed: run
-- supabase/add-image-column.sql once to add the column. Inserts without a
-- photo keep working either way.

create index if not exists items_date_idx on items (date_iso desc);
create index if not exists items_sample_idx on items (is_sample);

-- A table created here is owned by postgres and does not pick up the API
-- roles' default grants, so the service role needs them spelled out: without
-- this the route handlers get 42501 "permission denied for table items".
-- RLS no policies still keeps the anon key out.
grant usage, select on all sequences in schema public to service_role;
grant select, insert, update, delete on table public.items to service_role;

-- After `bun run seed` (which inserts explicit ids, so the
-- snapshot and the table share them), move the sequence past the seed:
--
--   select setval(pg_get_serial_sequence('items', 'id'), (select max(id) from items));
--
-- Without that line the next insert from the browser would collide with id 1.
