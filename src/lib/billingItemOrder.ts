import { arrayMove } from "@dnd-kit/sortable";

/** Keep line contents and stable IDs intact while updating their display order. */
export function reorderBillingItems<T extends { dragId: string; sort_order: number }>(items: T[], activeId: string, overId: string): T[] {
  const from = items.findIndex((item) => item.dragId === activeId);
  const to = items.findIndex((item) => item.dragId === overId);
  if (from < 0 || to < 0 || from === to) return items;
  return arrayMove(items, from, to).map((item, index) => ({ ...item, sort_order: index }));
}