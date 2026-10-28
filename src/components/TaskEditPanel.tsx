import { useEffect, useRef, useState } from 'react';
import { ArrowSquareOut, CheckCircle, Circle, CircleNotch, Trash, X } from '@phosphor-icons/react';
import { addDaysKey, dueLabel, todayKey } from '../services/taskDates';
import { taskTitle } from '../services/taskOrder';
import type { Task, TaskChanges } from '../types/tasks';

interface TaskEditPanelProps {
  task: Task;
  subtasks: Task[]; // by position; only shown for a top-level task
  now: Date;
  busyTaskId: string | null;
  onSave: (changes: TaskChanges) => void; // only the fields that changed
  onDelete: () => void;
  onToggleSubtask: (subtask: Task) => void;
  onOpenSubtask: (subtask: Task) => void;
  onAddSubtask: (title: string) => void;
  onClose: () => void;
}

// Glass panel to edit one task (spec 15), rendered inside .tasks-card like
// the calendar's event popover. Title, notes and due date are a draft: Save
// sends only what changed and closes, Cancel / Esc / X / a click outside
// discard it. A top-level task also lists its subtasks (complete, open, add).
// Delete asks for confirmation in the panel itself.
function TaskEditPanel({
  task,
  subtasks,
  now,
  busyTaskId,
  onSave,
  onDelete,
  onToggleSubtask,
  onOpenSubtask,
  onAddSubtask,
  onClose,
}: TaskEditPanelProps) {
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [due, setDue] = useState<string | null>(task.due);
  const [isPickingDate, setIsPickingDate] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const isBusy = busyTaskId !== null;
  const isTopLevel = task.parentId === null;
  const today = todayKey(now);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, [task.id]);

  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') onCloseRef.current();
    };
    const onPointerDown = (pointerEvent: PointerEvent) => {
      if (panelRef.current?.contains(pointerEvent.target as Node)) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, []);

  // The native picker opens on "Pick date"; browsers without showPicker()
  // still get the visible input
  useEffect(() => {
    if (!isPickingDate) return;
    const input = dateInputRef.current;
    input?.focus();
    try {
      input?.showPicker?.();
    } catch {
      // not allowed here: the visible input is enough
    }
  }, [isPickingDate]);

  const save = () => {
    const changes: TaskChanges = {};
    if (title !== task.title) changes.title = title;
    if (notes !== task.notes) changes.notes = notes;
    if (due !== task.due) changes.due = due;
    if (Object.keys(changes).length > 0) onSave(changes);
    onClose();
  };

  const addSubtask = () => {
    const subtaskTitle = newSubtask.trim();
    if (!subtaskTitle) return;
    onAddSubtask(subtaskTitle);
    setNewSubtask('');
  };

  return (
    <div ref={panelRef} className="task-edit-panel" role="dialog" aria-label={taskTitle(task)} tabIndex={-1}>
      <button type="button" className="cal-popover-close" onClick={onClose} aria-label="Close" title="Close">
        <X />
      </button>

      <input
        className="task-edit-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Title"
        aria-label="Title"
      />
      <textarea
        className="task-edit-notes"
        value={notes}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Notes"
        aria-label="Notes"
        rows={3}
      />

      <div className="task-edit-due">
        <span className="task-edit-label">{due ? dueLabel(due, now) : 'No date'}</span>
        <div className="task-edit-due-buttons">
          <button
            type="button"
            className={`task-edit-chip${due === today ? ' active' : ''}`}
            onClick={() => setDue(today)}
          >
            Today
          </button>
          <button
            type="button"
            className={`task-edit-chip${due === addDaysKey(today, 1) ? ' active' : ''}`}
            onClick={() => setDue(addDaysKey(today, 1))}
          >
            Tomorrow
          </button>
          <button type="button" className="task-edit-chip" onClick={() => setIsPickingDate(true)}>
            Pick date
          </button>
          <button type="button" className="task-edit-chip" onClick={() => setDue(null)} disabled={due === null}>
            Clear
          </button>
        </div>
        {isPickingDate && (
          <input
            ref={dateInputRef}
            type="date"
            className="task-edit-date-input"
            value={due ?? ''}
            onChange={(event) => setDue(event.target.value || null)}
            aria-label="Due date"
          />
        )}
      </div>

      {isTopLevel && (
        <div className="task-edit-subtasks">
          <div className="task-edit-label">Subtasks</div>
          {subtasks.map((subtask) => (
            <div key={subtask.id} className={`task-edit-subtask${subtask.completed ? ' is-completed' : ''}`}>
              <button
                type="button"
                className="task-check"
                disabled={isBusy}
                onClick={() => onToggleSubtask(subtask)}
                aria-label={subtask.completed ? 'Mark as not completed' : 'Mark as completed'}
              >
                {busyTaskId === subtask.id ? (
                  <CircleNotch className="task-spinner" />
                ) : subtask.completed ? (
                  <CheckCircle weight="fill" />
                ) : (
                  <Circle />
                )}
              </button>
              <button
                type="button"
                className="task-edit-subtask-title"
                disabled={isBusy}
                onClick={() => onOpenSubtask(subtask)}
              >
                {taskTitle(subtask)}
              </button>
            </div>
          ))}
          <input
            className="task-add-input"
            value={newSubtask}
            onChange={(event) => setNewSubtask(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                addSubtask();
              }
            }}
            placeholder="Add subtask"
            aria-label="Add subtask"
            disabled={isBusy}
          />
        </div>
      )}

      {task.webViewLink && (
        <a className="cal-popover-row cal-popover-link" href={task.webViewLink} target="_blank" rel="noopener noreferrer">
          <ArrowSquareOut />
          <span>Open in Google Tasks</span>
        </a>
      )}

      {confirmingDelete ? (
        <div className="task-edit-actions">
          <span className="task-edit-confirm">
            {isTopLevel && subtasks.length > 0
              ? `Delete task and its ${subtasks.length} subtasks?`
              : 'Delete task?'}
          </span>
          <button type="button" className="task-edit-btn" onClick={() => setConfirmingDelete(false)}>
            Cancel
          </button>
          <button
            type="button"
            className="task-edit-btn is-danger"
            disabled={isBusy}
            onClick={() => {
              onDelete();
              onClose();
            }}
          >
            Confirm
          </button>
        </div>
      ) : (
        <div className="task-edit-actions">
          <button
            type="button"
            className="task-edit-btn is-danger-text"
            disabled={isBusy}
            onClick={() => setConfirmingDelete(true)}
          >
            <Trash />
            Delete
          </button>
          <span className="task-edit-spacer" />
          <button type="button" className="task-edit-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="task-edit-btn is-primary" disabled={isBusy} onClick={save}>
            Save
          </button>
        </div>
      )}
    </div>
  );
}

export default TaskEditPanel;
