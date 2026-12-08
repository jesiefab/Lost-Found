-- Attached photos for reports. One photo per item; the bytes never travel in
-- the board payload (cards point at /api/items/<id>/image instead).
CREATE TABLE IF NOT EXISTS "item_images" (
  "item_id" BIGINT NOT NULL,
  "mime" TEXT NOT NULL,
  "data" BYTEA NOT NULL,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "item_images_pkey" PRIMARY KEY ("item_id"),
  CONSTRAINT "item_images_item_id_fkey" FOREIGN KEY ("item_id")
    REFERENCES "items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
