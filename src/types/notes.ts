// Notion notes (spec 17). Same shapes as server/notionNotesApi.ts, which
// keeps its own copy because it is compiled by tsconfig.node.json.

export type NotionColor =
  | 'default' | 'gray' | 'brown' | 'orange' | 'yellow'
  | 'green' | 'blue' | 'purple' | 'pink' | 'red';

export interface NoteLabel {
  name: string; // 'Tesis'
  color: NotionColor; // from the Notion schema
}

export interface Note {
  id: string; // Notion page id
  title: string; // plain text, may be ''
  content: string; // Markdown (GFM with breaks); old plain text reads the same
  labels: string[]; // names, in Notion's order
  pinned: boolean; // `fixed` property
  archived: boolean; // `archived` property
  createdTime: string; // ISO 8601 (page created_time)
  lastEditedTime: string; // ISO 8601 (page last_edited_time)
  url: string; // link to the page in Notion
}

export interface NotesBoard {
  labels: NoteLabel[]; // `Label` options, in schema order
  notes: Note[];
}

export interface NewNote {
  title: string;
  content: string;
  labels: string[];
  pinned: boolean;
}

export type NoteChanges = Partial<NewNote> & { archived?: boolean };

/** `ready` once a board loaded (or a load failed with no data: see loadError). */
export type NotesStatus = 'loading' | 'not-configured' | 'local-only' | 'schema' | 'ready';
