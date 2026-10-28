import { NOTES_ORDER_STORAGE_KEY, NOTES_ORDER_STORAGE_VERSION } from '../constants/notes';

// Manual (drag & drop) order of the Notes card, one per filter tab, kept in
// localStorage. Each tab stores note ids, first = top-left of the mosaic.
// Tabs are keyed by label name, so they follow the Notion schema: a label
// added later starts with no order, a removed one is pruned.

/** Tab key → note ids in the user's order. */
export type NotesOrders = Record<string, string[]>;

const ALL_TAB = 'all';

/** Storage key of a filter tab (null = All). */
export function notesTabKey(label: string | null): string {
  return label === null ? ALL_TAB : `label:${label}`;
}

// Best-effort: invalid JSON, another version or wrong types → no order at all,
// and a malformed tab is dropped without losing the others.
export function loadNotesOrders(): NotesOrders {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(NOTES_ORDER_STORAGE_KEY);
  } catch {
    return {};
  }
  if (raw === null) return {};

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return {};
  }
  if (typeof parsed !== 'object' || parsed === null) return {};
  const data = parsed as Record<string, unknown>;
  if (data.version !== NOTES_ORDER_STORAGE_VERSION) return {};
  if (typeof data.tabs !== 'object' || data.tabs === null) return {};

  const orders: NotesOrders = {};
  for (const [key, ids] of Object.entries(data.tabs as Record<string, unknown>)) {
    if (Array.isArray(ids) && ids.every((id) => typeof id === 'string')) orders[key] = ids;
  }
  return orders;
}

export function saveNotesOrders(orders: NotesOrders): void {
  try {
    window.localStorage.setItem(
      NOTES_ORDER_STORAGE_KEY,
      JSON.stringify({ version: NOTES_ORDER_STORAGE_VERSION, tabs: orders }),
    );
  } catch {
    // Storage unavailable or full: the order just isn't remembered
  }
}

/**
 * Drops the tabs of labels the schema no longer has and the ids of notes that
 * no longer exist. Returns `orders` itself when nothing changes.
 */
export function pruneNotesOrders(orders: NotesOrders, labels: string[], noteIds: Set<string>): NotesOrders {
  const validTabs = new Set([notesTabKey(null), ...labels.map(notesTabKey)]);
  let changed = false;
  const next: NotesOrders = {};
  for (const [key, ids] of Object.entries(orders)) {
    if (!validTabs.has(key)) {
      changed = true;
      continue;
    }
    const kept = ids.filter((id) => noteIds.has(id));
    if (kept.length !== ids.length) changed = true;
    if (kept.length > 0) next[key] = kept;
    else if (ids.length > 0) changed = true;
  }
  return changed ? next : orders;
}

/**
 * `notes` (already in their default order) rearranged by `ids`: notes the tab
 * has never ordered (new ones) keep their default order at the top, then the
 * ordered ones as stored.
 */
export function applyNotesOrder<T extends { id: string }>(notes: T[], ids: string[] | undefined): T[] {
  if (!ids || ids.length === 0) return notes;
  const rank = new Map(ids.map((id, index) => [id, index] as const));
  const unordered = notes.filter((note) => !rank.has(note.id));
  const ordered = notes.filter((note) => rank.has(note.id)).sort((a, b) => rank.get(a.id)! - rank.get(b.id)!);
  return [...unordered, ...ordered];
}

/**
 * `ids` with `dragId` moved into `targetId`'s slot (Keep-style): after the
 * target when dragged forward, before it when dragged backward. Returns
 * `ids` itself when nothing moves.
 */
export function moveNoteId(ids: string[], dragId: string, targetId: string): string[] {
  const from = ids.indexOf(dragId);
  const to = ids.indexOf(targetId);
  if (from === -1 || to === -1 || from === to) return ids;
  const next = ids.filter((id) => id !== dragId);
  next.splice(to, 0, dragId);
  return next;
}
