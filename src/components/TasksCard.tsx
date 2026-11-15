import { useEffect, useState } from 'react';
import { ArrowClockwise, CloudSlash, ListChecks, Lock, SignOut, WarningCircle } from '@phosphor-icons/react';
import { useGoogleTasks, type GoogleTasksState } from '../hooks/useGoogleTasks';
import { arrangeColumn, dropPreviousId, subtasksOf } from '../services/taskOrder';
import type { NewTask, Task } from '../types/tasks';
import { TasksHeaderSkeleton, TasksSkeleton } from './LoadingSkeletons';
import TaskColumn from './TaskColumn';
import TaskCreatePanel from './TaskCreatePanel';
import TaskEditPanel from './TaskEditPanel';

const NOW_TICK_MS = 60_000; // due chips ("Today", overdue) follow the date

function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), NOW_TICK_MS);
    return () => clearInterval(intervalId);
  }, []);
  return now;
}

// Body of every status except `ready` (same look as the calendar's states)
function TasksStateBody({ tasks }: { tasks: GoogleTasksState }) {
  switch (tasks.status) {
    case 'loading':
      return <TasksSkeleton />;
    case 'not-configured':
      return (
        <div className="cal-state">
          <p>Google is not configured</p>
          <p className="cal-state-hint">Fill the GOOGLE_* variables in .env</p>
        </div>
      );
    case 'local-only': {
      const { port } = window.location;
      return (
        <div className="cal-state">
          <Lock className="cal-state-icon" />
          <p>Google Tasks is only available on the PC</p>
          <p className="cal-state-hint">Open http://localhost{port ? `:${port}` : ''} on the PC to see your tasks</p>
        </div>
      );
    }
    case 'signed-out':
      return (
        <div className="cal-state">
          <button type="button" className="cal-state-btn" onClick={tasks.signIn}>
            Sign in with Google
          </button>
        </div>
      );
    case 'needs-scope':
      return (
        <div className="cal-state">
          <p>Tasks permission is missing</p>
          <button type="button" className="cal-state-btn" onClick={tasks.signIn}>
            Reconnect Google
          </button>
        </div>
      );
    case 'ready':
      return null;
  }
}

// Offline badge, refresh and sign out, right side of the header (only in
// `ready`). Disabled, like every action, while a mutation runs.
function TasksAccountControls({ tasks }: { tasks: GoogleTasksState }) {
  const isBusy = tasks.busyTaskId !== null;
  return (
    <div className="cal-account">
      {tasks.isOffline && (
        <div className="disconnected-badge cal-offline-badge">
          <CloudSlash />
          Offline
        </div>
      )}
      <button
        type="button"
        className={`cal-icon-btn${tasks.isRefreshing ? ' spinning' : ''}`}
        onClick={tasks.refresh}
        disabled={tasks.isRefreshing || isBusy}
        aria-label="Refresh tasks"
        title="Refresh tasks"
      >
        <ArrowClockwise />
      </button>
      <button
        type="button"
        className="cal-icon-btn"
        onClick={tasks.signOut}
        disabled={isBusy}
        aria-label="Sign out"
        title="Sign out"
      >
        <SignOut />
      </button>
    </div>
  );
}

// Google Tasks lists "Debo" / "Debería" / "Podría" as three columns (spec 15).
// Read and written through the Vite server, localhost only. Mounted only in
// the Tasks mode, so no request is made elsewhere.
function TasksCard() {
  const tasks = useGoogleTasks();
  const now = useNow();
  const isReady = tasks.status === 'ready';
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  // The open task and its list, looked up again after every reload
  const editingList = editingTaskId
    ? tasks.lists.find((list) => list.tasks.some((task) => task.id === editingTaskId))
    : undefined;
  const editingTask = editingList?.tasks.find((task) => task.id === editingTaskId);
  // Gone after a reload (deleted elsewhere, sign out...): close the panel
  if (editingTaskId && !editingTask && tasks.busyTaskId === null) setEditingTaskId(null);

  // Create panel: the list whose `+` opened it (null = closed), and the title
  // shown in that column while Google creates the task
  const [creatingInListId, setCreatingInListId] = useState<string | null>(null);
  const [creatingTitle, setCreatingTitle] = useState('');
  const foundLists = tasks.lists.filter((list) => list.id !== null);

  // Drag & drop: the dragged task and where it would land (list + index among
  // that list's pending top-level tasks). The task stays in place until Google
  // answers the move.
  const [draggingTask, setDraggingTask] = useState<Task | null>(null);
  const [dropTarget, setDropTarget] = useState<{ listId: string; index: number } | null>(null);

  const endDrag = () => {
    setDraggingTask(null);
    setDropTarget(null);
  };

  const updateDropTarget = (listId: string | null, index: number) =>
    setDropTarget((current) => {
      if (listId === null) return null;
      return current?.listId === listId && current.index === index ? current : { listId, index };
    });

  const dropAt = (listId: string, index: number) => {
    const task = draggingTask;
    endDrag();
    const destination = tasks.lists.find((list) => list.id === listId);
    if (!task || !destination) return;
    const drop = dropPreviousId(arrangeColumn(destination.tasks).topLevel, task, index);
    if (drop) void tasks.moveTask(task, listId, drop.previousId); // null: same place, no request
  };

  const toggleComplete = (task: Task) => {
    void tasks.updateTask(task, { completed: !task.completed });
  };
  const createTask = (listId: string, task: NewTask) => {
    setCreatingTitle(task.title);
    void tasks.createTask(listId, task);
  };

  return (
    <div className="card module-tasks">
      <div className="tasks-card">
        <div className="cal-header">
          <div className="cal-title">
            <ListChecks />
            <span>Tasks</span>
          </div>
          {isReady && <TasksAccountControls tasks={tasks} />}
          {tasks.status === 'loading' && <TasksHeaderSkeleton />}
        </div>

        {/* Failed mutation: closes by itself after TASKS_ERROR_TOAST_MS (hook) */}
        {tasks.error && (
          <div className="tasks-toast" role="alert">
            <WarningCircle />
            {tasks.error}
          </div>
        )}

        {isReady && tasks.loadError ? (
          <div className="cal-state">
            <p>Couldn't load tasks</p>
            <button type="button" className="cal-state-btn" onClick={tasks.refresh} disabled={tasks.isRefreshing}>
              Retry
            </button>
          </div>
        ) : isReady ? (
          <div className="tasks-columns">
            {tasks.lists.map((list) => (
              <TaskColumn
                key={list.key}
                list={list}
                now={now}
                busyTaskId={tasks.busyTaskId}
                onToggleComplete={toggleComplete}
                onOpenTask={(task) => setEditingTaskId(task.id)}
                creatingTitle={creatingTitle}
                onAddTask={(listId) => {
                  setEditingTaskId(null);
                  setCreatingInListId(listId);
                }}
                draggingTaskId={draggingTask?.id ?? null}
                dropIndex={dropTarget && dropTarget.listId === list.id ? dropTarget.index : null}
                onDragStartTask={setDraggingTask}
                onDragEndTask={endDrag}
                onDragOverIndex={updateDropTarget}
                onDropAtIndex={dropAt}
              />
            ))}
          </div>
        ) : (
          <TasksStateBody tasks={tasks} />
        )}

        {isReady && editingTask && editingList && (
          <TaskEditPanel
            key={editingTask.id}
            task={editingTask}
            subtasks={subtasksOf(editingList.tasks, editingTask.id)}
            now={now}
            busyTaskId={tasks.busyTaskId}
            onSave={(changes) => void tasks.updateTask(editingTask, changes)}
            onDelete={() => void tasks.deleteTask(editingTask)}
            onToggleSubtask={toggleComplete}
            onOpenSubtask={(subtask) => setEditingTaskId(subtask.id)}
            onAddSubtask={(title) => void tasks.createTask(editingTask.listId, { title }, editingTask.id)}
            onClose={() => setEditingTaskId(null)}
          />
        )}

        {isReady && creatingInListId && (
          <TaskCreatePanel
            lists={foundLists}
            initialListId={creatingInListId}
            now={now}
            isBusy={tasks.busyTaskId !== null}
            onCreate={createTask}
            onClose={() => setCreatingInListId(null)}
          />
        )}
      </div>
    </div>
  );
}

export default TasksCard;
