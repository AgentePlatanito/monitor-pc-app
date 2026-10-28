import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Archive, ArrowClockwise, CloudSlash, Lock, MagnifyingGlass, Note, Plus, WarningCircle, X } from '@phosphor-icons/react';
import { NOTE_MIN_COLUMN_WIDTH } from '../constants/notes';
import { useNotionNotes, type NotionNotesState } from '../hooks/useNotionNotes';
import { columnCount, distributeColumns, filterNotes, splitSections } from '../services/notesFilter';
import type { Note as NoteData, NoteLabel, NotionColor } from '../types/notes';
import NoteEditPanel from './NoteEditPanel';
import NoteItem from './NoteItem';

const MOSAIC_GAP = 12; // px, same as .notes-mosaic's gap
const NEW_NOTE = 'new'; // `editing` while the `+` panel is open

// Number of mosaic columns that fit the body's width, followed on resize
function useColumnCount(ref: RefObject<HTMLElement | null>, enabled: boolean): number {
  const [count, setCount] = useState(1);
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    const observer = new ResizeObserver(([entry]) => {
      setCount(columnCount(entry.contentRect.width, NOTE_MIN_COLUMN_WIDTH, MOSAIC_GAP));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, enabled]);
  return count;
}

// Body of every status except a loaded `ready` (same look as the calendar's states)
function NotesStateBody({ notes }: { notes: NotionNotesState }) {
  switch (notes.status) {
    case 'loading':
      return <div className="cal-state">Loading notes…</div>;
    case 'not-configured':
      return (
        <div className="cal-state">
          <p>Notion is not configured</p>
          <p className="cal-state-hint">Fill NOTION_TOKEN and NOTION_DATABASE_ID in .env</p>
        </div>
      );
    case 'local-only': {
      const { port } = window.location;
      return (
        <div className="cal-state">
          <Lock className="cal-state-icon" />
          <p>Notes are only available on the PC</p>
          <p className="cal-state-hint">Open http://localhost{port ? `:${port}` : ''} on the PC to see your notes</p>
        </div>
      );
    }
    case 'schema':
      return (
        <div className="cal-state">
          <p>Missing properties in Notion: {notes.missing.join(', ')}</p>
        </div>
      );
    case 'ready':
      return null;
  }
}

// Local search over the loaded notes, as you type. X or Esc clears it.
function NotesSearch({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div className="notes-search">
      <MagnifyingGlass className="notes-search-icon" />
      <input
        type="text"
        className="notes-search-input"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && value !== '') {
            event.stopPropagation();
            onChange('');
          }
        }}
        placeholder="Search"
        aria-label="Search notes"
      />
      {value !== '' && (
        <button type="button" className="notes-search-clear" onClick={() => onChange('')} aria-label="Clear search">
          <X />
        </button>
      )}
    </div>
  );
}

// All + one chip per `Label` option, in its Notion color. One active at a time.
function NotesLabelFilter({
  labels,
  active,
  onChange,
}: {
  labels: NoteLabel[];
  active: string | null;
  onChange: (label: string | null) => void;
}) {
  if (labels.length === 0) return null;
  return (
    <div className="notes-filters" role="group" aria-label="Filter by label">
      <button
        type="button"
        className={`notes-filter-chip${active === null ? ' is-active' : ''}`}
        onClick={() => onChange(null)}
        aria-pressed={active === null}
      >
        All
      </button>
      {labels.map((label) => (
        <button
          key={label.name}
          type="button"
          className={`notes-filter-chip note-label-${label.color}${active === label.name ? ' is-active' : ''}`}
          onClick={() => onChange(label.name)}
          aria-pressed={active === label.name}
        >
          {label.name}
        </button>
      ))}
    </div>
  );
}

// What every note of the mosaic shares
interface NoteItemContext {
  labelColors: Map<string, NotionColor>;
  showPin: boolean;
  busyNoteId: string | null;
  onTogglePin: (note: NoteData) => void;
  onOpen: (note: NoteData) => void;
}

function NotesMosaic({ notes, columns, context }: { notes: NoteData[]; columns: number; context: NoteItemContext }) {
  return (
    <div className="notes-mosaic">
      {distributeColumns(notes, columns).map((column, index) => (
        <div key={index} className="notes-column">
          {column.map((note) => (
            <NoteItem
              key={note.id}
              note={note}
              labelColors={context.labelColors}
              showPin={context.showPin}
              isPending={context.busyNoteId === note.id}
              disabled={context.busyNoteId !== null}
              onTogglePin={context.onTogglePin}
              onOpen={context.onOpen}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

// Notion notes in a Google Keep-style mosaic (spec 17). Read and written
// through the Vite server, localhost only. Mounted only in the Notes mode.
function NotesCard() {
  const notes = useNotionNotes();
  const isReady = notes.status === 'ready' && !notes.loadError;
  // Not persisted: entering Notes always starts with the archived notes hidden
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [activeLabel, setActiveLabel] = useState<string | null>(null); // null = All

  // Note panel: the open note's id, 'new' for `+`, null = closed
  const [editing, setEditing] = useState<string | null>(null);
  const editingNote = editing && editing !== NEW_NOTE ? notes.notes.find((note) => note.id === editing) : undefined;
  // Gone after a reload (deleted in Notion...): close the panel
  if (editing && editing !== NEW_NOTE && !editingNote && notes.busyNoteId === null) setEditing(null);
  const isBusy = notes.busyNoteId !== null;

  const bodyRef = useRef<HTMLDivElement>(null);
  const columns = useColumnCount(bodyRef, isReady);

  const labelColors = useMemo(
    () => new Map(notes.labels.map((label) => [label.name, label.color] as const)),
    [notes.labels],
  );
  // Search and label filter apply to both views; the sections stay
  const filtered = useMemo(() => filterNotes(notes.notes, query, activeLabel), [notes.notes, query, activeLabel]);
  const sections = useMemo(() => splitSections(filtered, showArchived), [filtered, showArchived]);
  const isEmpty = sections.pinned.length === 0 && sections.others.length === 0;
  const hasViewNotes = notes.notes.some((note) => note.archived === showArchived);
  const emptyMessage = hasViewNotes ? 'No notes match' : showArchived ? 'No archived notes' : 'No notes yet';
  // No pin in the Archived view
  const itemContext: NoteItemContext = {
    labelColors,
    showPin: !showArchived,
    busyNoteId: notes.busyNoteId,
    onTogglePin: notes.togglePin,
    onOpen: (note) => setEditing(note.id),
  };

  return (
    <div className="card module-notes">
      <div className="notes-card">
        <div className="cal-header">
          <div className="cal-title">
            <Note />
            <span>{showArchived ? 'Notes · Archived' : 'Notes'}</span>
          </div>
          {isReady && (
            <div className="cal-account">
              <NotesSearch value={query} onChange={setQuery} />
              {notes.isOffline && (
                <div className="disconnected-badge cal-offline-badge">
                  <CloudSlash />
                  Offline
                </div>
              )}
              <button
                type="button"
                className={`cal-icon-btn${notes.isRefreshing ? ' spinning' : ''}`}
                onClick={notes.refresh}
                disabled={notes.isRefreshing || isBusy}
                aria-label="Refresh notes"
                title="Refresh notes"
              >
                <ArrowClockwise />
              </button>
              <button
                type="button"
                className={`cal-icon-btn${showArchived ? ' is-active' : ''}`}
                onClick={() => setShowArchived((current) => !current)}
                aria-pressed={showArchived}
                aria-label="Archived"
                title="Archived"
              >
                <Archive />
              </button>
              {/* New notes are never archived: no `+` in the Archived view */}
              {!showArchived && (
                <button
                  type="button"
                  className="cal-icon-btn"
                  onClick={() => setEditing(NEW_NOTE)}
                  disabled={isBusy}
                  aria-label="New note"
                  title="New note"
                >
                  <Plus />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Failed pin: closes by itself after NOTES_ERROR_TOAST_MS (hook) */}
        {notes.error && (
          <div className="notes-toast" role="alert">
            <WarningCircle />
            {notes.error}
          </div>
        )}

        {notes.status === 'ready' && notes.loadError ? (
          <div className="cal-state">
            <p>Couldn't load notes</p>
            <button type="button" className="cal-state-btn" onClick={notes.refresh} disabled={notes.isRefreshing}>
              Retry
            </button>
          </div>
        ) : isReady ? (
          <>
            <NotesLabelFilter labels={notes.labels} active={activeLabel} onChange={setActiveLabel} />
            <div className="notes-body" ref={bodyRef}>
              {isEmpty ? (
                <div className="cal-state">{emptyMessage}</div>
              ) : sections.pinned.length > 0 ? (
                <>
                  <h4 className="notes-section-title">Pinned</h4>
                  <NotesMosaic notes={sections.pinned} columns={columns} context={itemContext} />
                  {sections.others.length > 0 && (
                    <>
                      <h4 className="notes-section-title">Others</h4>
                      <NotesMosaic notes={sections.others} columns={columns} context={itemContext} />
                    </>
                  )}
                </>
              ) : (
                <NotesMosaic notes={sections.others} columns={columns} context={itemContext} />
              )}
            </div>
          </>
        ) : (
          <NotesStateBody notes={notes} />
        )}

        {isReady && editing && (editing === NEW_NOTE || editingNote) && (
          <NoteEditPanel
            key={editing}
            note={editingNote ?? null}
            initialLabels={activeLabel ? [activeLabel] : []}
            labels={notes.labels}
            onCreate={notes.createNote}
            onUpdate={notes.updateNote}
            onDelete={notes.deleteNote}
            onClose={() => setEditing(null)}
          />
        )}
      </div>
    </div>
  );
}

export default NotesCard;
