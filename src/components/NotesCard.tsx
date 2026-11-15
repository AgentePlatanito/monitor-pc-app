import { useEffect, useMemo, useRef, useState, type DragEvent, type RefObject } from 'react';
import { Archive, ArrowClockwise, CloudSlash, Lock, MagnifyingGlass, Note, Plus, WarningCircle, X } from '@phosphor-icons/react';
import { NOTE_MIN_COLUMN_WIDTH } from '../constants/notes';
import { useNotesOrder } from '../hooks/useNotesOrder';
import { useNotionNotes, type NotionNotesState } from '../hooks/useNotionNotes';
import { columnCount, distributeColumns, filterNotes, sortByLastEdited, splitSections } from '../services/notesFilter';
import { applyNotesOrder, moveNoteId, notesTabKey } from '../services/notesOrder';
import type { Note as NoteData, NoteLabel, NotionColor } from '../types/notes';
import { NotesHeaderSkeleton, NotesSkeleton } from './LoadingSkeletons';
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
      return <NotesSkeleton />;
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

// Notes are only dropped on notes of their own section
type NoteSection = 'pinned' | 'others';

interface NoteDrag {
  id: string;
  section: NoteSection;
}

// What every note of the mosaic shares
interface NoteItemContext {
  labelColors: Map<string, NotionColor>;
  showPin: boolean;
  busyNoteId: string | null;
  onTogglePin: (note: NoteData) => void;
  onOpen: (note: NoteData) => void;
  dragging: NoteDrag | null;
  dropTargetId: string | null;
  onDragStart: (drag: NoteDrag) => void;
  onDragEnd: () => void;
  onDragOverNote: (id: string | null) => void; // null: not a valid target
  onDropOnNote: (id: string) => void;
}

// Drag & drop (mouse, native HTML5): the dragged note takes the slot of the
// note it is dropped on, within the same section. Off while a mutation runs.
function noteDragProps(note: NoteData, section: NoteSection, context: NoteItemContext) {
  const { dragging } = context;
  const isTarget = dragging !== null && dragging.section === section && dragging.id !== note.id;
  return {
    draggable: context.busyNoteId === null,
    onDragStart: (event: DragEvent<HTMLElement>) => {
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', note.id); // Firefox needs data to start a drag
      context.onDragStart({ id: note.id, section });
    },
    onDragEnd: context.onDragEnd,
    onDragOver: (event: DragEvent<HTMLElement>) => {
      if (!dragging) return;
      if (!isTarget) {
        context.onDragOverNote(null);
        return;
      }
      event.preventDefault();
      event.dataTransfer.dropEffect = 'move';
      context.onDragOverNote(note.id);
    },
    onDragLeave: (event: DragEvent<HTMLElement>) => {
      // Ignore moves onto the note's own children
      if (dragging && !event.currentTarget.contains(event.relatedTarget as Node | null)) context.onDragOverNote(null);
    },
    onDrop: (event: DragEvent<HTMLElement>) => {
      if (!isTarget) return;
      event.preventDefault();
      context.onDropOnNote(note.id);
    },
  };
}

function NotesMosaic({
  notes,
  section,
  columns,
  context,
}: {
  notes: NoteData[];
  section: NoteSection;
  columns: number;
  context: NoteItemContext;
}) {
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
              dragProps={noteDragProps(note, section, context)}
              isDragging={context.dragging?.id === note.id}
              isDropTarget={context.dropTargetId === note.id}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

interface NotesCardProps {
  newNoteRequested: boolean; // Alt+N pending, state of App
  onNewNoteHandled: () => void; // opened or dropped
}

// Notion notes in a Google Keep-style mosaic (spec 17). Read and written
// through the Vite server, localhost only. Mounted only in the Notes mode.
function NotesCard({ newNoteRequested, onNewNoteHandled }: NotesCardProps) {
  const notes = useNotionNotes();
  const isReady = notes.status === 'ready' && !notes.loadError;
  // Not persisted: entering Notes always starts with the archived notes hidden
  const [showArchived, setShowArchived] = useState(false);
  const [query, setQuery] = useState('');
  const [activeLabel, setActiveLabel] = useState<string | null>(null); // null = All
  // The active label was removed from the Notion schema: back to All
  if (isReady && activeLabel !== null && !notes.labels.some((label) => label.name === activeLabel)) {
    setActiveLabel(null);
  }

  // Drag & drop order, one per filter tab (All + each label), in localStorage
  const { orders, setTabOrder, prune } = useNotesOrder();
  const tabKey = notesTabKey(activeLabel);
  const tabOrder = orders[tabKey];
  const [dragging, setDragging] = useState<NoteDrag | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);

  // Forget the order of removed labels and deleted notes once the board is loaded
  useEffect(() => {
    if (!isReady) return;
    prune(
      notes.labels.map((label) => label.name),
      new Set(notes.notes.map((note) => note.id)),
    );
  }, [isReady, notes.labels, notes.notes, prune]);

  // Note panel: the open note's id, 'new' for `+`, null = closed
  const [editing, setEditing] = useState<string | null>(null);
  const editingNote = editing && editing !== NEW_NOTE ? notes.notes.find((note) => note.id === editing) : undefined;
  // Gone after a reload (deleted in Notion...): close the panel
  if (editing && editing !== NEW_NOTE && !editingNote && notes.busyNoteId === null) setEditing(null);
  const isBusy = notes.busyNoteId !== null;

  // Alt+N (spec 21): waits for the load and for a running mutation. It never
  // replaces a panel that is already open, and a load that doesn't end ready
  // drops the request, leaving that state on screen.
  if (newNoteRequested && isReady && !isBusy && editing === null) {
    setShowArchived(false);
    setEditing(NEW_NOTE);
  }
  const isNewNoteWaiting = notes.status === 'loading' || (isReady && isBusy);
  useEffect(() => {
    if (newNoteRequested && !isNewNoteWaiting) onNewNoteHandled();
  }, [newNoteRequested, isNewNoteWaiting, onNewNoteHandled]);

  const bodyRef = useRef<HTMLDivElement>(null);
  const columns = useColumnCount(bodyRef, isReady);

  const labelColors = useMemo(
    () => new Map(notes.labels.map((label) => [label.name, label.color] as const)),
    [notes.labels],
  );
  // Search and label filter apply to both views; the sections stay
  const filtered = useMemo(() => filterNotes(notes.notes, query, activeLabel), [notes.notes, query, activeLabel]);
  const sections = useMemo(
    () => splitSections(filtered, showArchived, tabOrder),
    [filtered, showArchived, tabOrder],
  );
  const isEmpty = sections.pinned.length === 0 && sections.others.length === 0;
  const hasViewNotes = notes.notes.some((note) => note.archived === showArchived);
  const emptyMessage = hasViewNotes ? 'No notes match' : showArchived ? 'No archived notes' : 'No notes yet';
  const endDrag = () => {
    setDragging(null);
    setDropTargetId(null);
  };

  // Moves the note in the whole tab (archived and searched-out notes
  // included), so a search or the Archived view keeps the rest in place
  const dropOnNote = (targetId: string) => {
    if (dragging && notes.busyNoteId === null) {
      const tabIds = applyNotesOrder(sortByLastEdited(filterNotes(notes.notes, '', activeLabel)), tabOrder).map(
        (note) => note.id,
      );
      const moved = moveNoteId(tabIds, dragging.id, targetId);
      if (moved !== tabIds) setTabOrder(tabKey, moved);
    }
    endDrag();
  };

  // No pin in the Archived view
  const itemContext: NoteItemContext = {
    labelColors,
    showPin: !showArchived,
    busyNoteId: notes.busyNoteId,
    onTogglePin: notes.togglePin,
    onOpen: (note) => setEditing(note.id),
    dragging,
    dropTargetId,
    onDragStart: setDragging,
    onDragEnd: endDrag,
    onDragOverNote: setDropTargetId,
    onDropOnNote: dropOnNote,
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
          {notes.status === 'loading' && <NotesHeaderSkeleton />}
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
                  <NotesMosaic notes={sections.pinned} section="pinned" columns={columns} context={itemContext} />
                  {sections.others.length > 0 && (
                    <>
                      <h4 className="notes-section-title">Others</h4>
                      <NotesMosaic notes={sections.others} section="others" columns={columns} context={itemContext} />
                    </>
                  )}
                </>
              ) : (
                <NotesMosaic notes={sections.others} section="others" columns={columns} context={itemContext} />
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
