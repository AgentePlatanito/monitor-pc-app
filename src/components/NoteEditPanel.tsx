import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Archive, ArrowSquareOut, PushPin, Trash, X } from '@phosphor-icons/react';
import { SHORTCUT_SAVE_CODE } from '../constants/shortcuts';
import { isCtrlOnly } from '../hooks/useGlobalShortcuts';
import { useNoteEditor } from '../hooks/useNoteEditor';
import { usePanelDismiss } from '../hooks/usePanelDismiss';
import NoteEditor from './NoteEditor';
import type { NewNote, Note, NoteChanges, NoteLabel } from '../types/notes';

interface NoteEditPanelProps {
  note: Note | null; // null = new note
  initialLabels: string[]; // new note: the label active in the filter
  labels: NoteLabel[]; // schema options, in order
  onCreate: (note: NewNote) => Promise<Note>;
  onUpdate: (id: string, changes: NoteChanges) => Promise<Note>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

// What runs against Notion; kept so Retry repeats exactly the failed one
type PanelAction = 'save' | 'archive' | 'unarchive' | 'delete';

const EDITED_FORMAT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function formatCreated(iso: string): string {
  const date = new Date(iso);
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: sameYear ? undefined : 'numeric' });
}

function sameLabels(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((label) => b.includes(label));
}

// Glass panel to create or edit one note (spec 17), centered inside
// .notes-card. Everything is a draft saved when the panel closes (Esc, X, a
// click outside), like Keep: no changes → no call; a new empty note is
// dropped. While saving the controls are disabled; if Notion fails the panel
// stays open with Retry / Discard so nothing is lost silently. Archive /
// Unarchive send the pending changes in the same update.
function NoteEditPanel({ note, initialLabels, labels, onCreate, onUpdate, onDelete, onClose }: NoteEditPanelProps) {
  // The note as it was when the panel opened: changes are measured against
  // it, so a background reload never touches the draft
  const [original] = useState(note);
  const [title, setTitle] = useState(note?.title ?? '');
  const { editor, baseline, getContent } = useNoteEditor(original?.content ?? '');
  const [selectedLabels, setSelectedLabels] = useState<string[]>(note?.labels ?? initialLabels);
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [running, setRunning] = useState<PanelAction | null>(null);
  const [failed, setFailed] = useState<PanelAction | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const isNew = original === null;
  const isArchived = original?.archived ?? false;
  const isSaving = running !== null;

  useEffect(() => {
    if (isNew) titleRef.current?.focus({ preventScroll: true });
    else panelRef.current?.focus({ preventScroll: true });
  }, [isNew]);

  // Only the fields that differ from the note as it was opened
  const pendingChanges = (): NoteChanges => {
    const changes: NoteChanges = {};
    if (title !== (original?.title ?? '')) changes.title = title;
    const content = getContent();
    if (content !== baseline) changes.content = content;
    if (!sameLabels(selectedLabels, original?.labels ?? [])) changes.labels = selectedLabels;
    if (pinned !== (original?.pinned ?? false)) changes.pinned = pinned;
    return changes;
  };

  const run = async (action: PanelAction) => {
    if (running) return;
    setRunning(action);
    setFailed(null);
    try {
      if (action === 'delete') {
        if (original) await onDelete(original.id);
      } else if (!original) {
        await onCreate({ title, content: getContent(), labels: selectedLabels, pinned });
      } else {
        const changes = pendingChanges();
        // Archiving unpins, like Keep: an archived pinned note has no section
        if (action === 'archive') Object.assign(changes, { archived: true, pinned: false });
        if (action === 'unarchive') changes.archived = false;
        await onUpdate(original.id, changes);
      }
    } catch (failure) {
      console.error(`Note ${action} failed:`, failure);
      setRunning(null);
      setFailed(action);
      return;
    }
    onClose();
  };

  // Esc, X or a click outside: save if something changed. After a failed
  // save it tries again (Discard is the way out); a failed delete is not
  // repeated by closing.
  const requestClose = () => {
    if (running) return;
    if (failed && failed !== 'delete') {
      void run(failed);
      return;
    }
    if (isNew) {
      const isEmpty = title.trim() === '' && editor.getText().trim() === '' && selectedLabels.length === 0;
      if (isEmpty) onClose();
      else void run('save');
      return;
    }
    if (Object.keys(pendingChanges()).length === 0) onClose();
    else void run('save');
  };
  usePanelDismiss(panelRef, requestClose);

  // Ctrl+S (spec 21): same flow as Esc. useGlobalShortcuts keeps it from the browser.
  const handleSaveShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isCtrlOnly(event) && event.code === SHORTCUT_SAVE_CODE && !event.repeat) requestClose();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleSaveShortcut(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const toggleLabel = (name: string) =>
    setSelectedLabels((current) =>
      current.includes(name) ? current.filter((label) => label !== name) : [...current, name],
    );

  return (
    <div
      ref={panelRef}
      className="task-edit-panel note-edit-panel"
      role="dialog"
      aria-label={isNew ? 'New note' : title || 'Note'}
      aria-busy={isSaving}
      tabIndex={-1}
    >
      <div className="note-edit-top">
        {!isArchived && (
          <button
            type="button"
            className={`note-edit-pin${pinned ? ' is-pinned' : ''}`}
            onClick={() => setPinned((current) => !current)}
            disabled={isSaving}
            aria-pressed={pinned}
            aria-label={pinned ? 'Unpin note' : 'Pin note'}
            title={pinned ? 'Unpin note' : 'Pin note'}
          >
            <PushPin weight={pinned ? 'fill' : 'regular'} />
          </button>
        )}
        <button
          type="button"
          className="cal-popover-close"
          onClick={requestClose}
          disabled={isSaving}
          aria-label="Close"
          title="Close"
        >
          <X />
        </button>
      </div>

      <input
        ref={titleRef}
        className="task-edit-title note-edit-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        disabled={isSaving}
        placeholder="Title"
        aria-label="Title"
      />
      <NoteEditor editor={editor} disabled={isSaving} />

      {labels.length > 0 && (
        <div className="task-edit-field">
          <div className="task-edit-label">Labels</div>
          <div className="notes-filters note-edit-labels" role="group" aria-label="Labels">
            {labels.map((label) => {
              const isSelected = selectedLabels.includes(label.name);
              return (
                <button
                  key={label.name}
                  type="button"
                  className={`notes-filter-chip note-label-${label.color}${isSelected ? ' is-active' : ''}`}
                  onClick={() => toggleLabel(label.name)}
                  disabled={isSaving}
                  aria-pressed={isSelected}
                >
                  {label.name}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {note && (
        <div className="note-edit-meta">
          <span>Edited {EDITED_FORMAT.format(new Date(note.lastEditedTime))}</span>
          <span>Created {formatCreated(note.createdTime)}</span>
        </div>
      )}

      {note && (
        <a className="cal-popover-row cal-popover-link" href={note.url} target="_blank" rel="noopener noreferrer">
          <ArrowSquareOut />
          <span>Open in Notion</span>
        </a>
      )}

      {running ? (
        <div className="task-edit-actions note-edit-status" role="status">
          {running === 'delete' ? 'Deleting…' : 'Saving…'}
        </div>
      ) : failed ? (
        <div className="task-edit-actions" role="alert">
          <span className="task-edit-confirm note-edit-error">
            {failed === 'delete' ? "Couldn't delete the note" : "Couldn't save"}
          </span>
          {failed === 'delete' ? (
            <button type="button" className="task-edit-btn" onClick={() => setFailed(null)}>
              OK
            </button>
          ) : (
            <>
              <button type="button" className="task-edit-btn" onClick={onClose}>
                Discard
              </button>
              <button type="button" className="task-edit-btn is-primary" onClick={() => void run(failed)}>
                Retry
              </button>
            </>
          )}
        </div>
      ) : confirmingDelete ? (
        <div className="task-edit-actions">
          <span className="task-edit-confirm">Delete this note?</span>
          <button type="button" className="task-edit-btn" onClick={() => setConfirmingDelete(false)}>
            Cancel
          </button>
          <button type="button" className="task-edit-btn is-danger" onClick={() => void run('delete')}>
            Delete
          </button>
        </div>
      ) : (
        !isNew && (
          <div className="task-edit-actions">
            <button type="button" className="task-edit-btn is-danger-text" onClick={() => setConfirmingDelete(true)}>
              <Trash />
              Delete
            </button>
            <span className="task-edit-spacer" />
            <button
              type="button"
              className="task-edit-btn"
              onClick={() => void run(isArchived ? 'unarchive' : 'archive')}
            >
              <Archive />
              {isArchived ? 'Unarchive' : 'Archive'}
            </button>
          </div>
        )
      )}
    </div>
  );
}

export default NoteEditPanel;
