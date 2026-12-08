import { getItem } from "@/lib/store";

export type AboutItem = { id: number; title: string; imageUrl: string | null };

/**
 * The reports a private message points at — title and photo — so the inbox and
 * the thread can show which post was commented on. A report deleted since then
 * is skipped; the message still shows its id.
 */
export async function aboutItems(ids: (number | null | undefined)[]): Promise<AboutItem[]> {
  const unique = [
    ...new Set(ids.filter((id): id is number => typeof id === "number" && id > 0)),
  ];
  const found = await Promise.all(unique.map((id) => getItem(id).catch(() => null)));
  return found
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .map((item) => ({
      id: item.id,
      title: item.title,
      imageUrl: item.hasImage ? `/api/items/${item.id}/image` : null,
    }));
}
