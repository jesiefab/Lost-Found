-- Comments on a post.
-- Run once in the Supabase SQL editor (project → SQL → New query).
--
-- Boards created before comments existed need this: without it the item dialog
-- says comments are not available yet and refuses to save one.

create table if not exists comments (
  id bigserial primary key,
  item_id bigint not null references items (id) on delete cascade,
  author_name text not null default '',
  author_email text not null default '',
  body text not null,
  created_at timestamptz not null default now()
);

alter table comments enable row level security;  -- and no policies: anon does nothing

create index if not exists comments_item_idx on comments (item_id, created_at);

-- Same grant story as items: a table created here is owned by postgres and does
-- not pick up the API roles' default grants, so the service role needs them
-- spelled out. RLS with no policies still keeps the anon key out.
grant usage, select on all sequences in schema public to service_role;
grant select, insert, delete on table public.comments to service_role;
