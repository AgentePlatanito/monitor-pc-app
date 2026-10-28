import type { Task } from '../types/tasks';

// Pure ordering helpers of the Tasks card (spec 15).

export interface PendingRow {
  task: Task;
  isSubtask: boolean;
}

export interface ColumnTasks {
  topLevel: Task[]; // pending top-level tasks in "My order"
  rows: PendingRow[]; // pending rows: each top-level task followed by its pending subtasks
  completed: Task[]; // every completed task, flat, most recent first
  progress: Map<string, { done: number; total: number }>; // per parent with subtasks
}

/** Shown title: an empty one reads "(No title)" (never written to Google). */
export function taskTitle(task: Task): string {
  return task.title.trim() || '(No title)';
}

/** Google's `position` is compared as a string. */
export function byPosition(a: Task, b: Task): number {
  return a.position < b.position ? -1 : a.position > b.position ? 1 : 0;
}

// Most recently completed first; tasks without a completion time go last
function byCompletedDesc(a: Task, b: Task): number {
  return (b.completedAt ?? '').localeCompare(a.completedAt ?? '');
}

/** Subtasks of `parentId`, pending and completed, by `position`. */
export function subtasksOf(tasks: Task[], parentId: string): Task[] {
  return tasks.filter((task) => task.parentId === parentId).sort(byPosition);
}

/**
 * `previous` for tasks.move when `task` is dropped at `index` among the
 * destination's pending top-level tasks (`destinationTopLevel`, in order,
 * still including `task` when it is the same list): the gap before the task at
 * `index`, or the end when `index === length`. Returns null when the drop
 * leaves the task where it already is. Computed from the sorted list, never
 * from the DOM, so the Completed section can't skew it.
 */
export function dropPreviousId(
  destinationTopLevel: Task[],
  task: Task,
  index: number,
): { previousId: string | null } | null {
  const currentIndex = destinationTopLevel.findIndex((candidate) => candidate.id === task.id);
  if (currentIndex !== -1 && (index === currentIndex || index === currentIndex + 1)) return null;
  const others = destinationTopLevel.filter((candidate) => candidate.id !== task.id);
  const adjusted = currentIndex !== -1 && currentIndex < index ? index - 1 : index;
  return { previousId: adjusted === 0 ? null : others[adjusted - 1].id };
}

/**
 * Pending top-level tasks by `position` with their pending subtasks below,
 * also by `position`. A pending subtask whose parent is not pending (only
 * possible after changes made elsewhere) goes at the end, still indented.
 */
export function arrangeColumn(tasks: Task[]): ColumnTasks {
  const pending = tasks.filter((task) => !task.completed);
  const topLevel = pending.filter((task) => task.parentId === null).sort(byPosition);
  const topLevelIds = new Set(topLevel.map((task) => task.id));
  const subtasks = pending.filter((task) => task.parentId !== null).sort(byPosition);

  const rows: PendingRow[] = [];
  for (const parent of topLevel) {
    rows.push({ task: parent, isSubtask: false });
    for (const child of subtasks) {
      if (child.parentId === parent.id) rows.push({ task: child, isSubtask: true });
    }
  }
  for (const orphan of subtasks) {
    if (!topLevelIds.has(orphan.parentId!)) rows.push({ task: orphan, isSubtask: true });
  }

  const progress = new Map<string, { done: number; total: number }>();
  for (const task of tasks) {
    if (task.parentId === null) continue;
    const entry = progress.get(task.parentId) ?? { done: 0, total: 0 };
    entry.total++;
    if (task.completed) entry.done++;
    progress.set(task.parentId, entry);
  }

  const completed = tasks.filter((task) => task.completed).sort(byCompletedDesc);
  return { topLevel, rows, completed, progress };
}
