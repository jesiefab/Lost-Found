-- Which report a private message was started from. Null for a plain message in
-- an existing conversation (a reply, or one addressed to a user directly).
ALTER TABLE "messages" ADD COLUMN IF NOT EXISTS "item_id" BIGINT;

DO $$
BEGIN
  ALTER TABLE "messages"
    ADD CONSTRAINT "messages_item_id_fkey" FOREIGN KEY ("item_id")
    REFERENCES "items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS "messages_item_idx" ON "messages"("item_id");
