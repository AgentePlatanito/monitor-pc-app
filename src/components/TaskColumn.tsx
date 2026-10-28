import { useMemo, useState, type DragEvent } from 'react';
import { CaretDown, CaretRight, CircleNotch, Plus } from '@phosphor-icons/react';
import { COMPLETED_VISIBLE_LIMIT } from '../constants/tasks';
import { creatingTaskId } from '../hooks/useGoogleTasks';
import { DUE_GROUP_LABELS, dueGroup, type DueGroup } from '../services/taskDates';
import { arrangeColumn } from '../services/taskOrder';
import type { Task, TaskList } from '../types/tasks';
import TaskItem from './TaskItem';

interface TaskColumnProps {
  list: TaskList;
  now: Date;
  busyTaskId: string | null;
  draggingTaskId: string | null; // a task is being dragged (from any column)
  dropIndex: number | null; // insertion index in this column, while hovered
  onToggleComplete: (task: Task) => void;
  onOpenTask: (task: Task) => void;
  creatingTitle: string; // title of the task being created, shown while it waits for Google
  onAddTask: (listId: string) => void; // `+`: opens the create panel
  onDragStartTask: (task: Task) => void;
  onDragEndTask: () => void;
  onDragOverIndex: (listId: string | null, index: number) => void; // null: a column that takes no drops
  onDropAtIndex: (listId: string, index: number) => void;
}

// One Google Tasks list: header with the name, the pending count and `+`,
// pending tasks by date (undated last, ties in "My order") with subtasks
// indented, split into Today (overdue included) / Tomorrow / Later sections
// by the top-level task's date, and a collapsible "Completed (n)" section (closed by default, not persisted, up to
// COMPLETED_VISIBLE_LIMIT). `+` opens the create panel (TasksCard); the new
// task waits for Google at the top of the list. A list missing in Google
// Tasks only shows a message.
//
// Drag & drop (mouse, native HTML5): only pending top-level tasks are
// draggable, and their subtasks travel with them. Drop indexes count pending
// top-level tasks: over a top-level row, its top half means "before it" and
// the bottom half "after it"; over a subtask, after its parent; the header is
// the top and anywhere else in the column the end.
function TaskColumn({
  list,
  now,
  busyTaskId,
  draggingTaskId,
  dropIndex,
  onToggleComplete,
  onOpenTask,
  creatingTitle,
  onAddTask,
  onDragStartTask,
  onDragEndTask,
  onDragOverIndex,
  onDropAtIndex,
}: TaskColumnProps) {
  const [completedOpen, setCompletedOpen] = useState(false);
  const { topLevel, rows, completed, progress } = useMemo(() => arrangeColumn(list.tasks), [list.tasks]);
  const topLevelIndex = useMemo(() => new Map(topLevel.map((task, index) => [task.id, index])), [topLevel]);
  // Top-level tasks are sorted by date, so each section starts at its first one
  const groupStarts = useMemo(() => {
    const starts = new Map<string, DueGroup>();
    let current: DueGroup | null = null;
    for (const task of topLevel) {
      const group = dueGroup(task.due, now);
      if (group !== current) starts.set(task.id, (current = group));
    }
    return starts;
  }, [topLevel, now]);
  const isBusy = busyTaskId !== null;
  const isDragging = draggingTaskId !== null;

  // One faint blurred wash in the middle of the column, in the list's color
  const columnOrbs = (
    <div className="task-column-orbs" aria-hidden="true">
      <div className="task-orb" />
    </div>
  );

  if (list.id === null) {
    return (
      <section
        className="task-column"
        data-list={list.key}
        aria-label={list.name}
        onDragOver={() => {
          if (isDragging) onDragOverIndex(null, 0);
        }}
      >
        {columnOrbs}
        <div className="task-column-header">
          <span className="task-column-name">{list.name}</span>
        </div>
        <p className="task-missing">List '{list.name}' not found in Google Tasks</p>
      </section>
    );
  }
  const listId = list.id;
  const isCreating = busyTaskId === creatingTaskId(listId);

  // Accepts the drag over this element and reports the insertion index
  const acceptDrag = (event: DragEvent<HTMLElement>, index: number) => {
    if (!isDragging) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    onDragOverIndex(listId, index);
  };

  const rowDragProps = (task: Task, isSubtask: boolean) => {
    if (task.completed) return undefined; // completed rows fall through to "end"
    if (isSubtask) {
      const parentIndex = task.parentId !== null ? topLevelIndex.get(task.parentId) : undefined;
      const index = parentIndex === undefined ? topLevel.length : parentIndex + 1;
      return { onDragOver: (event: DragEvent<HTMLDivElement>) => acceptDrag(event, index) };
    }
    const index = topLevelIndex.get(task.id) ?? topLevel.length;
    return {
      draggable: !isBusy,
      onDragStart: (event: DragEvent<HTMLDivElement>) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', task.id);
        onDragStartTask(task);
      },
      onDragEnd: onDragEndTask,
      onDragOver: (event: DragEvent<HTMLDivElement>) => {
        const rect = event.currentTarget.getBoundingClientRect();
        acceptDrag(event, event.clientY < rect.top + rect.height / 2 ? index : index + 1);
      },
    };
  };

  const renderItem = (task: Task, isSubtask: boolean) => (
    <TaskItem
      key={task.id}
      task={task}
      now={now}
      isSubtask={isSubtask}
      subtaskProgress={isSubtask ? null : (progress.get(task.id) ?? null)}
      isPending={busyTaskId === task.id}
      disabled={isBusy}
      onToggleComplete={onToggleComplete}
      onOpen={onOpenTask}
      dragProps={rowDragProps(task, isSubtask)}
    />
  );

  const dropIndicator = <div className="task-drop-indicator" aria-hidden="true" />;

  return (
    <section
      className="task-column"
      data-list={list.key}
      aria-label={list.name}
      onDragOver={(event) => acceptDrag(event, topLevel.length)}
      onDrop={(event) => {
        if (!isDragging) return;
        event.preventDefault();
        onDropAtIndex(listId, dropIndex ?? topLevel.length);
      }}
    >
      {columnOrbs}
      <div className="task-column-header" onDragOver={(event) => acceptDrag(event, 0)}>
        <span className="task-column-name">{list.name}</span>
        <span className="task-column-count">{rows.length}</span>
        <button
          type="button"
          className="cal-icon-btn task-column-add"
          onClick={() => onAddTask(listId)}
          disabled={isBusy}
          aria-label={`Add a task to ${list.name}`}
          title="Add task"
        >
          <Plus />
        </button>
      </div>

      <div className="task-column-body">
        {/* The new task waits for Google in place, at the top */}
        {isCreating && (
          <div className="task-item is-pending" aria-busy="true">
            <span className="task-check">
              <CircleNotch className="task-spinner" />
            </span>
            <div className="task-body">
              <div className="task-title">{creatingTitle}</div>
            </div>
          </div>
        )}

        {rows.map(({ task, isSubtask }) => {
          const header = groupStarts.get(task.id);
          return (
            <div key={task.id} className="task-row">
              {header && <div className="task-group-header">{DUE_GROUP_LABELS[header]}</div>}
              {!isSubtask && dropIndex === topLevelIndex.get(task.id) && dropIndicator}
              {renderItem(task, isSubtask)}
            </div>
          );
        })}
        {dropIndex === topLevel.length && dropIndicator}

        {completed.length > 0 && (
          <div className="task-completed-section">
            <button
              type="button"
              className="task-completed-toggle"
              onClick={() => setCompletedOpen((open) => !open)}
              aria-expanded={completedOpen}
            >
              {completedOpen ? <CaretDown /> : <CaretRight />}
              Completed ({completed.length})
            </button>
            {completedOpen && completed.slice(0, COMPLETED_VISIBLE_LIMIT).map((task) => renderItem(task, false))}
          </div>
        )}
      </div>
    </section>
  );
}

export default TaskColumn;
