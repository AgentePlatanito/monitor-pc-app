import type { Note } from '../types/notes';
import { markdownToPlainText } from './noteMarkdown';
import { applyNotesOrder } from './notesOrder';

// Order, search and mosaic helpers of the Notes card (spec 17).

/** Most recently edited first. Notion's minute resolution keeps ties in arrival order (stable sort). */
export function sortByLastEdited(notes: Note[]): Note[] {
  return [...notes].sort((a, b) => Date.parse(b.lastEditedTime) - Date.parse(a.lastEditedTime));
}

/** Lowercase without diacritics: "Tésis" → "tesis". */
export function normalizeSearch(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

// Per note, so a key press doesn't parse every note's Markdown again. A saved or
// reloaded note is a new object, and the old entry goes away with the old one.
const searchableContent = new WeakMap<Note, string>();

function getSearchableContent(note: Note): string {
  let content = searchableContent.get(note);
  if (content === undefined) {
    content = normalizeSearch(markdownToPlainText(note.content));
    searchableContent.set(note, content);
  }
  return content;
}

/**
 * Notes whose title or content contains `query` (trimmed, case- and
 * accent-insensitive) and that carry `label` (null = All). Both at once. The
 * content is searched without its Markdown symbols.
 */
export function filterNotes(notes: Note[], query: string, label: string | null): Note[] {
  const needle = normalizeSearch(query.trim());
  return notes.filter(
    (note) =>
      (label === null || note.labels.includes(label)) &&
      (needle === '' || normalizeSearch(note.title).includes(needle) || getSearchableContent(note).includes(needle)),
  );
}

export interface NoteSections {
  pinned: Note[]; // always empty in the Archived view
  others: Note[];
}

/**
 * Normal view: non-archived notes split by `pinned`. Archived view: only the
 * archived notes, in a single section. Each one sorted by last edit, then by
 * the tab's drag & drop order (`orderIds`, see notesOrder.ts).
 */
export function splitSections(notes: Note[], showArchived: boolean, orderIds?: string[]): NoteSections {
  const visible = applyNotesOrder(
    sortByLastEdited(notes.filter((note) => note.archived === showArchived)),
    orderIds,
  );
  if (showArchived) return { pinned: [], others: visible };
  return {
    pinned: visible.filter((note) => note.pinned),
    others: visible.filter((note) => !note.pinned),
  };
}

/** How many mosaic columns of at least `minWidth` fit in `width`. */
export function columnCount(width: number, minWidth: number, gap: number): number {
  return Math.max(1, Math.floor((width + gap) / (minWidth + gap)));
}

/**
 * Deals the notes, in order, to the column with the fewest notes (leftmost on
 * ties), so the mosaic reads left to right like Keep.
 */
export function distributeColumns(notes: Note[], count: number): Note[][] {
  const columns: Note[][] = Array.from({ length: Math.max(1, count) }, () => []);
  for (const note of notes) {
    let shortest = 0;
    for (let i = 1; i < columns.length; i++) {
      if (columns[i].length < columns[shortest].length) shortest = i;
    }
    columns[shortest].push(note);
  }
  return columns;
}
