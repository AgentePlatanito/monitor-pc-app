import { useEffect, useRef, useState } from 'react';
import { Circle, X } from '@phosphor-icons/react';
import { usePanelDismiss } from '../hooks/usePanelDismiss';
import type { NewTask, TaskList } from '../types/tasks';
import TaskDueField from './TaskDueField';

interface TaskCreatePanelProps {
  lists: TaskList[]; // only the ones found in Google Tasks
  initialListId: string; // the column whose `+` opened the panel
  now: Date;
  isBusy: boolean;
  onCreate: (listId: string, task: NewTask) => void;
  onClose: () => void;
}

// Glass panel to create a task (spec 15), same look and fields as the edit
// panel: title, notes, due date, list and subtasks. Subtasks are a draft list
// of titles (add with Enter, remove with ×) created right after the task.
// Create (or Enter in the title) sends it and closes; Cancel / Esc / X / a
// click outside discard it.
function TaskCreatePanel({ lists, initialListId, now, isBusy, onCreate, onClose }: TaskCreatePanelProps) {
  const [listId, setListId] = useState(initialListId);
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [due, setDue] = useState<string | null>(null);
  const [subtasks, setSubtasks] = useState<string[]>([]);
  const [newSubtask, setNewSubtask] = useState('');
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  usePanelDismiss(panelRef, onClose);

  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);

  const canCreate = title.trim() !== '' && !isBusy;

  const create = () => {
    if (!canCreate) return;
    // A subtask typed but not yet added with Enter is kept too
    const pendingSubtask = newSubtask.trim();
    onCreate(listId, {
      title: title.trim(),
      notes: notes.trim(),
      due,
      subtasks: pendingSubtask ? [...subtasks, pendingSubtask] : subtasks,
    });
    onClose();
  };

  const addSubtask = () => {
    const subtaskTitle = newSubtask.trim();
    if (!subtaskTitle) return;
    setSubtasks((current) => [...current, subtaskTitle]);
    setNewSubtask('');
  };

  return (
    <div ref={panelRef} className="task-edit-panel" role="dialog" aria-label="New task" tabIndex={-1}>
      <button type="button" className="cal-popover-close" onClick={onClose} aria-label="Close" title="Close">
        <X />
      </button>

      <input
        ref={titleRef}
        className="task-edit-title"
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            create();
          }
        }}
        placeholder="New task"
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

      <TaskDueField due={due} now={now} onChange={setDue} />

      <div className="task-edit-field">
        <span className="task-edit-label">List</span>
        <div className="task-edit-due-buttons" role="radiogroup" aria-label="List">
          {lists.map((list) => (
            <button
              key={list.key}
              type="button"
              role="radio"
              aria-checked={list.id === listId}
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

      <div className="task-edit-actions">
        <span className="task-edit-spacer" />
        <button type="button" className="task-edit-btn" onClick={onClose}>
          Cancel
        </button>
        <button type="button" className="task-edit-btn is-primary" disabled={!canCreate} onClick={create}>
          Create
        </button>
      </div>
    </div>
  );
}

export default TaskCreatePanel;
