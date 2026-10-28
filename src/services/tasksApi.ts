import type { NewTask, Task, TaskBoardDto, TaskChanges, TaskDto, TaskList } from '../types/tasks';
import { CALENDAR_AUTH_START_URL } from './calendarApi';

// Same-origin routes served by server/tasksRoutes.ts (through the calendar
// plugin, which owns the Google token), localhost only.
const API_BASE = '/api/tasks';
export const TASKS_AUTH_START_URL = `${CALENDAR_AUTH_START_URL}?return=tasks`;

export class TasksHttpError extends Error {
  readonly status: number;
  /** 401 reason: 'signed-out' (no token) or 'scope' (Tasks permission missing). */
  readonly reason: string | null;

  constructor(status: number, reason: string | null) {
    super(`Tasks API responded ${status}`);
    this.name = 'TasksHttpError';
    this.status = status;
    this.reason = reason;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: 'no-store', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { reason?: unknown } | null;
    throw new TasksHttpError(response.status, typeof body?.reason === 'string' ? body.reason : null);
  }
  return (response.status === 204 ? undefined : await response.json()) as T;
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

/** Throws TasksHttpError: 401 signed out / missing scope, 403 not localhost. */
export async function fetchTaskBoard(): Promise<TaskList[]> {
  const board = await request<TaskBoardDto>('/board');
  return board.lists;
}

/** Creates one task (its `subtasks` are not sent: see useGoogleTasks). */
export function createTaskRequest(listId: string, task: NewTask, parentId?: string): Promise<TaskDto> {
  const body: Record<string, unknown> = { listId, title: task.title };
  if (task.notes) body.notes = task.notes;
  if (task.due) body.due = task.due;
  if (parentId) body.parentId = parentId;
  return post<TaskDto>('/create', body);
}

export function updateTaskRequest(task: Task, changes: TaskChanges): Promise<TaskDto> {
  return post<TaskDto>('/update', { listId: task.listId, taskId: task.id, ...changes });
}

export function deleteTaskRequest(task: Task): Promise<void> {
  return post<void>('/delete', { listId: task.listId, taskId: task.id });
}

export function moveTaskRequest(task: Task, destinationListId: string, previousId: string | null): Promise<TaskDto> {
  return post<TaskDto>('/move', { listId: task.listId, taskId: task.id, destinationListId, previousId });
}
