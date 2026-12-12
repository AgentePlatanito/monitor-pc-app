import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { ArrowSquareOut, CheckCircle, Circle, CircleNotch, Trash, X } from '@phosphor-icons/react';
import { SHORTCUT_SAVE_CODE } from '../constants/shortcuts';
import { isCtrlOnly } from '../hooks/useGlobalShortcuts';
import { usePanelDismiss } from '../hooks/usePanelDismiss';
import { taskTitle } from '../services/taskOrder';
import type { Task, TaskChanges } from '../types/tasks';
import TaskDueField from './TaskDueField';

interface TaskEditPanelProps {
  task: Task;
  subtasks: Task[]; // by position; only shown for a top-level task
  now: Date;
  busyTaskId: string | null;
  onSave: (changes: TaskChanges) => Promise<boolean>; // only the fields that changed
  onDelete: () => Promise<boolean>;
  onToggleSubtask: (subtask: Task) => void;
  onOpenSubtask: (subtask: Task) => void;
  onAddSubtask: (title: string) => void;
  onClose: () => void;
}

type PanelAction = 'save' | 'delete';

// Glass panel to edit one task (specs 15 and 24), rendered inside .tasks-card
// like the calendar's event popover. Title, notes and due date are a draft:
// Save (or Ctrl+S) sends only what changed and waits for Google before closing;
// on failure the panel stays open with Retry / Discard so edits are never lost.
// Cancel / Esc / X / a click outside discard it while idle. A top-level task
// also lists its subtasks (complete, open, add). Delete asks for confirmation
// in the panel itself.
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
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [newSubtask, setNewSubtask] = useState('');
  const [running, setRunning] = useState<PanelAction | null>(null);
  const [failed, setFailed] = useState<PanelAction | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const isSaving = running !== null;
  const isBusy = busyTaskId !== null || isSaving;
  const isTopLevel = task.parentId === null;
  usePanelDismiss(panelRef, onClose, !isSaving);

  useEffect(() => {
    panelRef.current?.focus({ preventScroll: true });
  }, [task.id]);

  const save = async () => {
    if (isBusy) return;
    const changes: TaskChanges = {};
    if (title !== task.title) changes.title = title;
    if (notes !== task.notes) changes.notes = notes;
    if (due !== task.due) changes.due = due;
    if (Object.keys(changes).length === 0) {
      onClose();
      return;
    }
    setRunning('save');
    setFailed(null);
    const ok = await onSave(changes);
    if (ok) {
      onClose();
      return;
    }
    setRunning(null);
    setFailed('save');
  };

  const remove = async () => {
    if (isBusy) return;
    setConfirmingDelete(false);
    setRunning('delete');
    setFailed(null);
    const ok = await onDelete();
    if (ok) {
      onClose();
      return;
    }
    setRunning(null);
    setFailed('delete');
  };

  // Ctrl+S (spec 24): saves changes when not in delete confirmation.
  const handleSaveShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (
      isCtrlOnly(event) &&
      event.code === SHORTCUT_SAVE_CODE &&
      !event.repeat &&
      !confirmingDelete &&
      failed !== 'delete'
    ) {
      void save();
    }
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleSaveShortcut(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const addSubtask = () => {
    const subtaskTitle = newSubtask.trim();
    if (!subtaskTitle) return;
    onAddSubtask(subtaskTitle);
    setNewSubtask('');
  };

  return (
    <div
      ref={panelRef}
      className="task-edit-panel"
      role="dialog"
      aria-label={taskTitle(task)}
      aria-busy={isSaving}
      tabIndex={-1}
    >
      <button
        type="button"
        className="cal-popover-close"
        onClick={onClose}
        disabled={isSaving}
        aria-label="Close"
        title="Close"
      >
        <X />
      </button>

      <input
        className="task-edit-title"
        value={title}
        disabled={isSaving}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Title"
        aria-label="Title"
      />
      <textarea
        className="task-edit-notes"
        value={notes}
        disabled={isSaving}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Notes"
        aria-label="Notes"
        rows={3}
      />

      <TaskDueField due={due} now={now} disabled={isSaving} onChange={setDue} />

      {isTopLevel && (
        <div className="task-edit-field task-edit-subtasks">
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

      {running ? (
        <div className="task-edit-actions note-edit-status" role="status">
          {running === 'delete' ? 'Deleting…' : 'Saving…'}
        </div>
      ) : failed === 'save' ? (
        <div className="task-edit-actions" role="alert">
          <span className="task-edit-confirm note-edit-error">Couldn't save the task</span>
          <button type="button" className="task-edit-btn" onClick={onClose}>
            Discard
          </button>
          <button type="button" className="task-edit-btn is-primary" disabled={isBusy} onClick={() => void save()}>
            Retry
          </button>
        </div>
      ) : failed === 'delete' ? (
        <div className="task-edit-actions" role="alert">
          <span className="task-edit-confirm note-edit-error">Couldn't delete the task</span>
          <button type="button" className="task-edit-btn" onClick={() => setFailed(null)}>
            OK
          </button>
          <button type="button" className="task-edit-btn is-danger" disabled={isBusy} onClick={() => void remove()}>
            Retry
          </button>
        </div>
      ) : confirmingDelete ? (
        <div className="task-edit-actions">
          <span className="task-edit-confirm">
            {isTopLevel && subtasks.length > 0
              ? `Delete task and its ${subtasks.length} subtasks?`
              : 'Delete task?'}
          </span>
          <button type="button" className="task-edit-btn" onClick={() => setConfirmingDelete(false)}>
            Cancel
          </button>
          <button type="button" className="task-edit-btn is-danger" disabled={isBusy} onClick={() => void remove()}>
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
          <button type="button" className="task-edit-btn is-primary" disabled={isBusy} onClick={() => void save()}>
            Save
          </button>
        </div>
      )}
    </div>
  );
}

export default TaskEditPanel;
