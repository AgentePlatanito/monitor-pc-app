import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Circle, X } from '@phosphor-icons/react';
import { SHORTCUT_SAVE_CODE } from '../constants/shortcuts';
import { isCtrlOnly } from '../hooks/useGlobalShortcuts';
import type { CreateTaskProgress, CreateTaskResult } from '../hooks/useGoogleTasks';
import { usePanelDismiss } from '../hooks/usePanelDismiss';
import type { NewTask, TaskList } from '../types/tasks';
import TaskDueField from './TaskDueField';

interface TaskCreatePanelProps {
  lists: TaskList[]; // only the ones found in Google Tasks
  initialListId: string; // the column whose `+` opened the panel
  now: Date;
  isBusy: boolean;
  onCreate: (listId: string, task: NewTask, progress?: CreateTaskProgress) => Promise<CreateTaskResult>;
  onClose: () => void;
}

// Glass panel to create a task (specs 15 and 24), same look and fields as the
// edit panel: title, notes, due date, list and subtasks. Subtasks are a draft
// list of titles (add with Enter, remove with ×) created right after the task.
// Create (Enter in the title, or Ctrl+S) waits for Google before closing; on
// failure the panel stays open with Retry / Cancel so the draft is never lost.
function TaskCreatePanel({ lists, initialListId, now, isBusy, onCreate, onClose }: TaskCreatePanelProps) {
  const [listId, setListId] = useState(initialListId);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [due, setDue] = useState<string | null>(null);
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [failed, setFailed] = useState(false);
  const [createdParentId, setCreatedParentId] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  usePanelDismiss(panelRef, onClose, !isCreating);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const parentLocked = isCreating || createdParentId !== null;
  const canCreate = (createdParentId !== null || title.trim() !== '') && !isBusy && !isCreating;

  const create = async () => {
    if (!canCreate) return;
    // A subtask typed but not yet added with Enter is kept too
    const pendingSubtask = newSubtask.trim();
    const nextSubtasks = pendingSubtask ? [...subtasks, pendingSubtask] : subtasks;
    if (pendingSubtask) {
      setSubtasks(nextSubtasks);
      setNewSubtask('');
    }
    setIsCreating(true);
    setFailed(false);

    const result = await onCreate(
      listId,
      {
        title: title.trim(),
        notes: notes.trim(),
        due,
        subtasks: nextSubtasks,
      },
      createdParentId ? { parentId: createdParentId } : undefined,
    );

    if (result.ok) {
      onClose();
      return;
    }
    if (result.parentId) {
      setCreatedParentId(result.parentId);
      setSubtasks(result.remainingSubtasks);
    }
    setIsCreating(false);
    setFailed(true);
  };

  // Ctrl+S (spec 24): creates the task when valid. useGlobalShortcuts keeps it from the browser.
  const handleSaveShortcut = useEffectEvent((event: KeyboardEvent) => {
    if (isCtrlOnly(event) && event.code === SHORTCUT_SAVE_CODE && !event.repeat) void create();
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleSaveShortcut(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const addSubtask = () => {
    const subtaskTitle = newSubtask.trim();
    if (!subtaskTitle) return;
    setSubtasks((current) => [...current, subtaskTitle]);
    setNewSubtask('');
  };

  return (
    <div
      ref={panelRef}
      className="task-edit-panel"
      role="dialog"
      aria-label="New task"
      aria-busy={isCreating}
      tabIndex={-1}
    >
      <button
        type="button"
        className="cal-popover-close"
        onClick={onClose}
        disabled={isCreating}
        aria-label="Close"
        title="Close"
      >
        <X />
      </button>

      <input
        ref={titleRef}
        className="task-edit-title"
        value={title}
        disabled={parentLocked}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            void create();
          }
        }}
        placeholder="New task"
        aria-label="Title"
      />
      <textarea
        className="task-edit-notes"
        value={notes}
        disabled={parentLocked}
        onChange={(event) => setNotes(event.target.value)}
        placeholder="Notes"
        aria-label="Notes"
        rows={3}
      />

      <TaskDueField due={due} now={now} disabled={parentLocked} onChange={setDue} />

      <div className="task-edit-field">
        <span className="task-edit-label">List</span>
        <div className="task-edit-due-buttons" role="radiogroup" aria-label="List">
          {lists.map((list) => (
            <button
              key={list.key}
              type="button"
              role="radio"
              aria-checked={list.id === listId}
              disabled={parentLocked}
              className={`task-edit-chip${list.id === listId ? ' active' : ''}`}
              onClick={() => list.id && setListId(list.id)}
            >
              {list.name}
            </button>
          ))}
        </div>
      </div>

      <div className="task-edit-field task-edit-subtasks">
        <div className="task-edit-label">Subtasks</div>
        {subtasks.map((subtask, index) => (
          <div key={index} className="task-edit-subtask">
            <span className="task-check" aria-hidden="true">
              <Circle />
            </span>
            <span className="task-edit-subtask-title is-draft">{subtask}</span>
            <button
              type="button"
              className="cal-icon-btn task-edit-subtask-remove"
              disabled={isCreating}
              onClick={() => setSubtasks((current) => current.filter((_, i) => i !== index))}
              aria-label={`Remove subtask ${subtask}`}
              title="Remove"
            >
              <X />
            </button>
          </div>
        ))}
        <input
          className="task-add-input"
          value={newSubtask}
          disabled={isCreating}
          onChange={(event) => setNewSubtask(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              addSubtask();
            }
          }}
          placeholder="Add subtask"
          aria-label="Add subtask"
        />
      </div>

      {isCreating ? (
        <div className="task-edit-actions note-edit-status" role="status">
          Creating…
        </div>
      ) : failed ? (
        <div className="task-edit-actions" role="alert">
          <span className="task-edit-confirm note-edit-error">
            {createdParentId ? "Task created — couldn't save all subtasks" : "Couldn't create the task"}
          </span>
          <button type="button" className="task-edit-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="task-edit-btn is-primary" disabled={!canCreate} onClick={() => void create()}>
            Retry
          </button>
        </div>
      ) : (
        <div className="task-edit-actions">
          <span className="task-edit-spacer" />
          <button type="button" className="task-edit-btn" onClick={onClose}>
            Cancel
          </button>
          <button type="button" className="task-edit-btn is-primary" disabled={!canCreate} onClick={() => void create()}>
            Create
          </button>
        </div>
      )}
    </div>
  );
}

export default TaskCreatePanel;
