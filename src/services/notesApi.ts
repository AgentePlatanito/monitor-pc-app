import type { NewNote, Note, NoteChanges, NotesBoard } from '../types/notes';

// Same-origin routes served by server/notesPlugin.ts, localhost only.
const API_BASE = '/api/notes';

export class NotesHttpError extends Error {
  readonly status: number;
  /** 409 reason: 'schema' when required properties are missing. */
  readonly reason: string | null;
  /** 409 schema: the missing (or mistyped) property names. */
  readonly missing: string[];

  constructor(status: number, reason: string | null, missing: string[]) {
    super(`Notes API responded ${status}`);
    this.name = 'NotesHttpError';
    this.status = status;
    this.reason = reason;
    this.missing = missing;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: 'no-store', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { reason?: unknown; missing?: unknown } | null;
    const missing = Array.isArray(body?.missing) ? body.missing.filter((name) => typeof name === 'string') : [];
    throw new NotesHttpError(response.status, typeof body?.reason === 'string' ? body.reason : null, missing);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Throws NotesHttpError: 403 not localhost, 503 not configured, 409 schema. */
export function fetchNotesBoard(): Promise<NotesBoard> {
  return request<NotesBoard>('/board');
}

export function createNoteRequest(note: NewNote): Promise<Note> {
  return post<Note>('/create', note);
}

/** Sends only the given (changed) fields. */
export function updateNoteRequest(id: string, changes: NoteChanges): Promise<Note> {
  return post<Note>('/update', { id, ...changes });
}

/** The page goes to Notion's trash. */
export function deleteNoteRequest(id: string): Promise<void> {
  return post<void>('/delete', { id });
}
