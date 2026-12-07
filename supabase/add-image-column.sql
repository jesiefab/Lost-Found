-- Adds the photo column to a board created before the attach-image option.
-- Run once in the Supabase SQL editor (project → SQL → New query), then reload
-- the app. Reports without a photo keep working whether or not you run this.

alter table items add column if not exists image text not null default '';

-- PostgREST caches the table shape; this asks it to re-read it right away
-- instead of waiting for the next schema reload.
notify pgrst, 'reload schema';
