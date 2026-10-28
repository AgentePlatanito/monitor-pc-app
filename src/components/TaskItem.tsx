import type { HTMLAttributes } from 'react';
import { CheckCircle, Circle, CircleNotch } from '@phosphor-icons/react';
import { dueLabel, dueState } from '../services/taskDates';
import { taskTitle } from '../services/taskOrder';
import type { Task } from '../types/tasks';

interface TaskItemProps {
  task: Task;
  now: Date;
  isSubtask: boolean; // indented under its parent
  subtaskProgress: { done: number; total: number } | null; // parents with subtasks only
  isPending: boolean; // this task's mutation is in progress
  disabled: boolean; // any mutation is in progress
  onToggleComplete: (task: Task) => void;
  onOpen?: (task: Task) => void;
  dragProps?: HTMLAttributes<HTMLDivElement>; // draggable + drag handlers, set by the column
}

function firstLine(text: string): string {
  return text.split('\n').find((line) => line.trim() !== '')?.trim() ?? '';
}

// One task row: circle to complete / un-complete, title, first line of the
// notes, due chip and "2/5" on parents. Clicking the row (outside the circle)
// opens the edit panel.
function TaskItem({
  task,
  now,
  isSubtask,
  subtaskProgress,
  isPending,
  disabled,
  onToggleComplete,
  onOpen,
  dragProps,
}: TaskItemProps) {
  const notes = firstLine(task.notes);
  const due = task.due;
  const state = due ? dueState(due, now) : null;
  const dueClass = state === 'today' ? ' is-today' : state === 'overdue' && !task.completed ? ' is-overdue' : '';

  return (
    <div
      className={`task-item${isSubtask ? ' is-subtask' : ''}${task.completed ? ' is-completed' : ''}${isPending ? ' is-pending' : ''}`}
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      aria-disabled={onOpen ? disabled : undefined}
      onClick={() => {
        if (!disabled) onOpen?.(task);
      }}
      onKeyDown={(event) => {
        if (!onOpen || disabled || event.target !== event.currentTarget) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onOpen(task);
        }
      }}
      {...dragProps}
    >
      <button
        type="button"
        className="task-check"
        disabled={disabled}
        aria-label={task.completed ? 'Mark as not completed' : 'Mark as completed'}
        title={task.completed ? 'Mark as not completed' : 'Mark as completed'}
        onClick={(event) => {
          event.stopPropagation();
          onToggleComplete(task);
        }}
      >
        {isPending ? <CircleNotch className="task-spinner" /> : task.completed ? <CheckCircle weight="fill" /> : <Circle />}
      </button>
      <div className="task-body">
        <div className="task-title">{taskTitle(task)}</div>
        {notes && <div className="task-notes">{notes}</div>}
        {(due || subtaskProgress) && (
          <div className="task-meta">
            {due && <span className={`task-due${dueClass}`}>{dueLabel(due, now)}</span>}
            {subtaskProgress && (
              <span className="task-progress">
                {subtaskProgress.done}/{subtaskProgress.total}
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default TaskItem;
