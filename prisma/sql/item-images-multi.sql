-- Several photos per report (max 5), ordered by position.
--
-- The table started with one row per item: `item_id` was the primary key. This
-- adds a row id and a position, so five photos can live side by side. The
-- existing rows survive and become position 0. Safe to run twice.
ALTER TABLE "item_images" ADD COLUMN IF NOT EXISTS "id" BIGSERIAL;
ALTER TABLE "item_images" ADD COLUMN IF NOT EXISTS "position" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "item_images" ALTER COLUMN "position" SET NOT NULL;

-- Drop the old single-photo primary key, and add the row id one if it is gone.
DO $$
DECLARE
  key_name text;
  key_definition text;
BEGIN
  SELECT conname, pg_get_constraintdef(oid)
    INTO key_name, key_definition
    FROM pg_constraint
   WHERE conrelid = 'item_images'::regclass
     AND contype = 'p';

  IF key_name IS NOT NULL AND key_definition NOT LIKE '%(id)%' THEN
    EXECUTE format('ALTER TABLE "item_images" DROP CONSTRAINT %I', key_name);
    key_name := NULL;
  END IF;

  IF key_name IS NULL THEN
    ALTER TABLE "item_images" ADD CONSTRAINT "item_images_pkey" PRIMARY KEY ("id");
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS "item_images_item_position_key"
  ON "item_images" ("item_id", "position");
