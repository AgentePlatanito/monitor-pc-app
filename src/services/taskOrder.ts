import type { Task } from '../types/tasks';

// Pure ordering helpers of the Tasks card (spec 15).

export interface PendingRow {
  task: Task;
  isSubtask: boolean;
}

export interface ColumnTasks {
  topLevel: Task[]; // pending top-level tasks by date, then "My order"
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

/**
 * Minutes since midnight of the first 24-hour time ("9:30", "14:05") in the
 * title, or null when it has none.
 */
export function titleTimeMinutes(task: Task): number | null {
  const match = /(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/.exec(task.title);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/**
 * Pending order: earliest `due` first (the 'YYYY-MM-DD' strings sort as
 * dates), tasks without a date last; then by the time in the title (earliest
 * first, tasks without one after); ties by `position`.
 */
export function byDueThenPosition(a: Task, b: Task): number {
  if (a.due !== b.due) {
    if (a.due === null) return 1;
    if (b.due === null) return -1;
    return a.due < b.due ? -1 : 1;
  }
  const timeA = titleTimeMinutes(a);
  const timeB = titleTimeMinutes(b);
  if (timeA !== timeB) {
    if (timeA === null) return 1;
    if (timeB === null) return -1;
    return timeA - timeB;
  }
  return byPosition(a, b);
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
 * Pending top-level tasks by date (then `position`) with their pending
 * subtasks below, in the same order. A pending subtask whose parent is not pending (only
 * possible after changes made elsewhere) goes at the end, still indented.
 */
export function arrangeColumn(tasks: Task[]): ColumnTasks {
  const pending = tasks.filter((task) => !task.completed);
  const topLevel = pending.filter((task) => task.parentId === null).sort(byDueThenPosition);
  const topLevelIds = new Set(topLevel.map((task) => task.id));
  const subtasks = pending.filter((task) => task.parentId !== null).sort(byDueThenPosition);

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
