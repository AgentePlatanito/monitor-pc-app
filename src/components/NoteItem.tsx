import type { HTMLAttributes } from 'react';
import { CircleNotch, PushPin } from '@phosphor-icons/react';
import NoteContent from './NoteContent';
import type { Note, NotionColor } from '../types/notes';

interface NoteItemProps {
  note: Note;
  labelColors: Map<string, NotionColor>; // from the Notion schema
  showPin: boolean; // false in the Archived view
  isPending: boolean; // this note's mutation is in progress
  disabled: boolean; // any mutation is in progress
  onTogglePin: (note: Note) => void;
  onOpen: (note: Note) => void;
  dragProps?: HTMLAttributes<HTMLElement>; // draggable + drag handlers, set by the card
  isDragging?: boolean; // this note is being dragged
  isDropTarget?: boolean; // the dragged note would take this note's slot
}

// One note of the mosaic (spec 17): bold title, formatted content cut at 10
// lines and the label chips in their Notion colors. Empty titles are not shown.
// The pin shows on hover / focus, always when pinned and on touch screens.
// Clicking the note (or Enter / Space) opens the note panel.
// The note is tinted with its first label's color (none without labels).
// Dragging it onto another note of the same section reorders the tab.
function NoteItem({
  note,
  labelColors,
  showPin,
  isPending,
  disabled,
  onTogglePin,
  onOpen,
  dragProps,
  isDragging = false,
  isDropTarget = false,
}: NoteItemProps) {
  const tint = note.labels.length > 0 ? ` note-label-${labelColors.get(note.labels[0]) ?? 'default'}` : '';
  return (
    <article
      className={`note-item${tint}${note.pinned ? ' is-pinned' : ''}${isPending ? ' is-pending' : ''}${
        isDragging ? ' is-dragging' : ''
      }${isDropTarget ? ' is-drop-target' : ''}`}
      role="button"
      tabIndex={0}
      aria-disabled={disabled}
      {...dragProps}
      onClick={() => {
        if (!disabled) onOpen(note);
      }}
      onKeyDown={(event) => {
        if (disabled || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(note);
        }
      }}
    >
      {showPin && (
        <button
          type="button"
          className="note-pin"
          disabled={disabled}
          aria-pressed={note.pinned}
          aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
          title={note.pinned ? 'Unpin note' : 'Pin note'}
          onClick={(event) => {
            event.stopPropagation();
            onTogglePin(note);
          }}
        >
          {isPending ? <CircleNotch className="task-spinner" /> : <PushPin weight={note.pinned ? 'fill' : 'regular'} />}
        </button>
      )}
      {note.title.trim() !== '' && <h3 className="note-title">{note.title}</h3>}
      {note.content !== '' && <NoteContent content={note.content} />}
      {note.labels.length > 0 && (
        <div className="note-labels">
          {note.labels.map((label) => (
            <span key={label} className={`note-label note-label-${labelColors.get(label) ?? 'default'}`}>
              {label}
            </span>
          ))}
        </div>
      )}
    </article>
  );
}

export default NoteItem;
