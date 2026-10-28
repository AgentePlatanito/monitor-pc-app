import type { TaskListKey } from '../types/tasks';

export const TASK_LISTS: { key: TaskListKey; name: string }[] = [
  { key: 'debo', name: 'Debo 🔴' },
  { key: 'deberia', name: 'Debería 🟡' },
  { key: 'podria', name: 'Podría 🟢' },
];
export const TASKS_REFRESH_INTERVAL_MS = 300_000;
export const TASKS_ERROR_TOAST_MS = 6_000;
export const COMPLETED_VISIBLE_LIMIT = 50;
