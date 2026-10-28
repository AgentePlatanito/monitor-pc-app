import { useCallback, useEffect, useRef, useState } from 'react';
import { NOTES_ERROR_TOAST_MS, NOTES_REFRESH_INTERVAL_MS } from '../constants/notes';
import {
  createNoteRequest,
  deleteNoteRequest,
  fetchNotesBoard,
  NotesHttpError,
  updateNoteRequest,
} from '../services/notesApi';
import type { NewNote, Note, NoteChanges, NoteLabel, NotesStatus } from '../types/notes';

export interface NotionNotesState {
  status: NotesStatus;
  labels: NoteLabel[];
  notes: Note[];
  missing: string[]; // `schema`: the properties Notion lacks
  isRefreshing: boolean;
  isOffline: boolean; // the last refresh failed and earlier data is still shown
  loadError: boolean; // the load failed and there is no earlier data
  busyNoteId: string | null; // mutation in progress (null = none)
  error: string | null; // failed pin notice, cleared after NOTES_ERROR_TOAST_MS
  refresh: () => void;
  togglePin: (note: Note) => void;
  // These reject when Notion fails, so the panel can keep its draft
  createNote: (note: NewNote) => Promise<Note>;
  updateNote: (id: string, changes: NoteChanges) => Promise<Note>;
  deleteNote: (id: string) => Promise<void>;
}

/** busyNoteId while creating a note, which has no id yet. */
export const CREATING_NOTE_ID = 'create';

export class NotesBusyError extends Error {
  constructor() {
    super('Another note change is in progress');
    this.name = 'NotesBusyError';
  }
}

// Board of the Notes mode (spec 17). Loads on mount, every
// NOTES_REFRESH_INTERVAL_MS and on Retry. Mutations wait for Notion, run one
// at a time and replace the note with Notion's answer instead of reloading
// the whole board.
export function useNotionNotes(): NotionNotesState {
  const [status, setStatus] = useState<NotesStatus>('loading');
  const [labels, setLabels] = useState<NoteLabel[]>([]);
  const [notes, setNotes] = useState<Note[]>([]);
  const [missing, setMissing] = useState<string[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(true); // the mount load
  const [isOffline, setIsOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncIdRef = useRef(0); // only the latest sync may write state
  const hasDataRef = useRef(false);
  const busyRef = useRef(false); // synchronous guard: one mutation at a time

  const clearBoard = useCallback(() => {
    hasDataRef.current = false;
    setLabels([]);
    setNotes([]);
    setIsOffline(false);
    setLoadError(false);
  }, []);

  // Drops any in-flight sync: only the latest one may write state
  const invalidateSync = useCallback(() => {
    syncIdRef.current++;
  }, []);

  // Callers set isRefreshing to true before calling it
  const sync = useCallback(async () => {
    const syncId = ++syncIdRef.current;
    const isStale = () => syncId !== syncIdRef.current;
    try {
      let board;
      try {
        board = await fetchNotesBoard();
      } catch (loadFailure) {
        if (isStale()) return;
        if (loadFailure instanceof NotesHttpError && loadFailure.status === 503) {
          clearBoard();
          setStatus('not-configured');
        } else if (loadFailure instanceof NotesHttpError && loadFailure.status === 403) {
          clearBoard();
          setStatus('local-only');
        } else if (loadFailure instanceof NotesHttpError && loadFailure.reason === 'schema') {
          clearBoard();
          setMissing(loadFailure.missing);
          setStatus('schema');
        } else {
          console.error('Notes board failed:', loadFailure);
          if (hasDataRef.current) setIsOffline(true);
          else setLoadError(true);
          setStatus('ready');
        }
        return;
      }
      if (isStale()) return;
      hasDataRef.current = true;
      setLabels(board.labels);
      setNotes(board.notes);
      setMissing([]);
      setIsOffline(false);
      setLoadError(false);
      setStatus('ready');
    } finally {
      if (!isStale()) setIsRefreshing(false);
    }
  }, [clearBoard]);

  // Mount and every NOTES_REFRESH_INTERVAL_MS
  useEffect(() => {
    void sync();
    const intervalId = setInterval(() => {
      setIsRefreshing(true);
      void sync();
    }, NOTES_REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      invalidateSync(); // drop the in-flight sync on unmount
    };
  }, [sync, invalidateSync]);

  // The pin notice closes by itself
  useEffect(() => {
    if (!error) return;
    const timeoutId = setTimeout(() => setError(null), NOTES_ERROR_TOAST_MS);
    return () => clearTimeout(timeoutId);
  }, [error]);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    void sync();
  }, [sync]);

  // Runs one mutation at a time; rejects with NotesBusyError while another
  // one is in progress. A reload still in flight is dropped once the
  // mutation succeeds, so it can't bring back the note's previous state.
  const mutate = useCallback(
    async <T>(busyId: string, run: () => Promise<T>): Promise<T> => {
      if (busyRef.current) throw new NotesBusyError();
      busyRef.current = true;
      setBusyNoteId(busyId);
      try {
        const result = await run();
        invalidateSync();
        setIsRefreshing(false);
        return result;
      } finally {
        busyRef.current = false;
        setBusyNoteId(null);
      }
    },
    [invalidateSync],
  );

  const replaceNote = useCallback((updated: Note) => {
    setNotes((current) => current.map((note) => (note.id === updated.id ? updated : note)));
  }, []);

  const updateNote = useCallback(
    (id: string, changes: NoteChanges) =>
      mutate(id, async () => {
        const updated = await updateNoteRequest(id, changes);
        replaceNote(updated);
        return updated;
      }),
    [mutate, replaceNote],
  );

  const createNote = useCallback(
    (note: NewNote) =>
      mutate(CREATING_NOTE_ID, async () => {
        const created = await createNoteRequest(note);
        setNotes((current) => [created, ...current]);
        return created;
      }),
    [mutate],
  );

  const deleteNote = useCallback(
    (id: string) =>
      mutate(id, async () => {
        await deleteNoteRequest(id);
        setNotes((current) => current.filter((note) => note.id !== id));
      }),
    [mutate],
  );

  // Pin straight from the mosaic: failures only show the toast
  const togglePin = useCallback(
    (note: Note) => {
      setError(null);
      updateNote(note.id, { pinned: !note.pinned }).catch((pinFailure: unknown) => {
        if (pinFailure instanceof NotesBusyError) return;
        console.error('Note pin failed:', pinFailure);
        setError(note.pinned ? "Couldn't unpin the note" : "Couldn't pin the note");
      });
    },
    [updateNote],
  );

  return {
    status,
    labels,
    notes,
    missing,
    isRefreshing,
    isOffline,
    loadError,
    busyNoteId,
    error,
    refresh,
    togglePin,
    createNote,
    updateNote,
    deleteNote,
  };
}
