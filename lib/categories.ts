/**
 * One list of categories for the whole UI.
 *
 * `value` is what is stored on an item and what /api/search filters on; the
 * label is only what people read. The dataset only carries six categories, so
 * every label maps onto one of them.
 */
export type CategoryOption = { value: string; label: string };

export const CATEGORY_OPTIONS: CategoryOption[] = [
  { value: "phone", label: "Electronics & Gadgets" },
  { value: "id", label: "IDs & Identification" },
  { value: "bag", label: "Bags & Accessories" },
  { value: "umbrella", label: "Personal Belongings" },
  { value: "paper", label: "Documents & Papers" },
  { value: "other", label: "Others" },
];

export const DEFAULT_CATEGORY = "other";

export function categoryLabel(value: string): string {
  return CATEGORY_OPTIONS.find((option) => option.value === value)?.label ?? value;
}
