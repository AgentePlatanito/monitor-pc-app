// Google Tasks API client (spec 15): the three lists "Debo" / "Debería" /
// "Podría" matched by name, their tasks, the DTO sent to the browser and the
// writes (create, update with cascading completion, delete, move). Only fetch.
//
// `due` travels as 'YYYY-MM-DD' end to end: Google stores it as midnight UTC,
// and going through `new Date()` in Lima (UTC−5) would show the previous day.

const API_BASE = 'https://tasks.googleapis.com/tasks/v1';
export const TASKS_API_TIMEOUT_MS = 10_000;
const PAGE_SIZE = 100;
const MAX_PAGES = 10; // 1000 tasks per list

// Same shapes as src/types/tasks.ts; the server keeps its own copy because it
// is compiled by tsconfig.node.json.
export type TaskListKey = 'debo' | 'deberia' | 'podria';

export interface TaskDto {
  id: string;
  listId: string;
  title: string;
  notes: string; // '' when there are none
  due: string | null; // 'YYYY-MM-DD'
  completed: boolean;
  completedAt: string | null; // ISO, only to sort the Completed section
  parentId: string | null; // null = top level
  position: string; // Google's order, compared as strings
  webViewLink: string | null;
}

export interface TaskListDto {
  key: TaskListKey;
  name: string; // Google's name, or the expected one when it does not exist
  id: string | null; // null = not found in Google Tasks
  tasks: TaskDto[]; // all of them, pending and completed, flat
}

export interface TaskBoardDto {
  lists: TaskListDto[]; // always 3, in debo / deberia / podria order
}

const EXPECTED_LISTS: ReadonlyArray<{ key: TaskListKey; name: string }> = [
  { key: 'debo', name: 'Debo 🔴' },
  { key: 'deberia', name: 'Debería 🟡' },
  { key: 'podria', name: 'Podría 🟢' },
];

export class TasksApiError extends Error {
  /** HTTP status from Google, or null for a network failure. */
  readonly status: number | null;
  /** Google answered 403 because the access token lacks the Tasks scope. */
  readonly insufficientScope: boolean;

  constructor(message: string, status: number | null = null, insufficientScope = false) {
    super(message);
    this.name = 'TasksApiError';
    this.status = status;
    this.insufficientScope = insufficientScope;
  }
}

interface GoogleTaskList {
  id: string;
  title?: string;
}

interface GoogleTask {
  id: string;
  title?: string;
  notes?: string;
  due?: string;
  status?: 'needsAction' | 'completed';
  completed?: string;
  parent?: string;
  position?: string;
  webViewLink?: string;
  deleted?: boolean;
}

/**
 * Lowercase, without accents, emoji or other symbols and with collapsed
 * spaces: "deberia" and "Debería  🟡" both match "Debería 🟡".
 */
function normalizeListName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function isInsufficientScope(response: Response, body: unknown): boolean {
  if (response.status !== 403) return false;
  if (/insufficient_scope/i.test(response.headers.get('www-authenticate') ?? '')) return true;
  const error = (body as { error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] } } | null)
    ?.error;
  return (
    (error?.errors ?? []).some((e) => e.reason === 'insufficientPermissions') ||
    (error?.details ?? []).some((d) => d.reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT')
  );
}

async function request(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  accessToken: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
): Promise<unknown> {
  const url = new URL(`${API_BASE}${path}`);
  if (options.query) url.search = new URLSearchParams(options.query).toString();
  const headers: Record<string, string> = { Authorization: `Bearer ${accessToken}` };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(TASKS_API_TIMEOUT_MS),
    });
  } catch (error) {
    throw new TasksApiError(`Google Tasks request failed: ${(error as Error).message}`);
  }

  if (response.status === 204) return null;
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new TasksApiError(
      `Google Tasks responded ${response.status}`,
      response.status,
      isInsufficientScope(response, body),
    );
  }
  return body;
}

function taskPath(listId: string, taskId?: string): string {
  const base = `/lists/${encodeURIComponent(listId)}/tasks`;
  return taskId ? `${base}/${encodeURIComponent(taskId)}` : base;
}

/** 'YYYY-MM-DD' → the RFC 3339 Google expects (it ignores the time part). */
function dueToGoogle(due: string): string {
  return `${due}T00:00:00.000Z`;
}

function dueKey(due: string | undefined): string | null {
  // First 10 characters of Google's RFC 3339, never through Date.
  const key = due?.slice(0, 10) ?? '';
  return /^\d{4}-\d{2}-\d{2}$/.test(key) ? key : null;
}

function toTaskDto(listId: string, task: GoogleTask): TaskDto {
  const completed = task.status === 'completed';
  return {
    id: task.id,
    listId,
    title: task.title ?? '',
    notes: task.notes ?? '',
    due: dueKey(task.due),
    completed,
    completedAt: completed ? (task.completed ?? null) : null,
    parentId: task.parent ?? null,
    position: task.position ?? '',
    webViewLink: task.webViewLink?.trim() || null,
  };
}

async function listTaskLists(accessToken: string): Promise<GoogleTaskList[]> {
  const body = (await request('GET', '/users/@me/lists', accessToken, {
    query: { maxResults: String(PAGE_SIZE) },
  })) as { items?: GoogleTaskList[] };
  return body.items ?? [];
}

/** Every task of a list (completed and hidden included), up to MAX_PAGES pages. */
export async function listTasks(accessToken: string, listId: string): Promise<TaskDto[]> {
  const tasks: TaskDto[] = [];
  let pageToken: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const query: Record<string, string> = {
      showCompleted: 'true',
      showHidden: 'true',
      maxResults: String(PAGE_SIZE),
    };
    if (pageToken) query.pageToken = pageToken;
    const body = (await request('GET', taskPath(listId), accessToken, { query })) as {
      items?: GoogleTask[];
      nextPageToken?: string;
    };
    for (const task of body.items ?? []) {
      if (!task.deleted) tasks.push(toTaskDto(listId, task));
    }
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return tasks;
}

/**
 * The three lists with their tasks. A list missing in Google comes back with
 * `id: null` and no tasks; when two lists match the same name the first one
 * Google returns wins. Throws TasksApiError when any request fails.
 */
export async function fetchTaskBoard(accessToken: string): Promise<TaskBoardDto> {
  const googleLists = await listTaskLists(accessToken);
  const matched = EXPECTED_LISTS.map((expected) => {
    const wanted = normalizeListName(expected.name);
    const list = googleLists.find((candidate) => normalizeListName(candidate.title ?? '') === wanted);
    return { expected, list };
  });

  const tasksPerList = await Promise.all(
    matched.map(({ list }) => (list ? listTasks(accessToken, list.id) : Promise.resolve([]))),
  );

  return {
    lists: matched.map(({ expected, list }, index) => ({
      key: expected.key,
      name: list?.title?.trim() || expected.name,
      id: list?.id ?? null,
      tasks: tasksPerList[index],
    })),
  };
}

export interface CreateTaskInput {
  title: string;
  notes?: string;
  due?: string; // 'YYYY-MM-DD'
  parentId?: string;
}

export interface UpdateTaskChanges {
  title?: string;
  notes?: string;
  due?: string | null; // null clears the date
  completed?: boolean;
}

function childrenOf(tasks: TaskDto[], parentId: string): TaskDto[] {
  return tasks
    .filter((task) => task.parentId === parentId)
    .sort((a, b) => (a.position < b.position ? -1 : a.position > b.position ? 1 : 0));
}

function completionPatch(completed: boolean): Record<string, unknown> {
  return completed ? { status: 'completed' } : { status: 'needsAction', completed: null };
}

async function patchTask(
  accessToken: string,
  listId: string,
  taskId: string,
  patch: Record<string, unknown>,
): Promise<GoogleTask> {
  return (await request('PATCH', taskPath(listId, taskId), accessToken, { body: patch })) as GoogleTask;
}

/** Without parentId it lands at the top of the list; with it, first subtask of that parent. */
export async function createTask(accessToken: string, listId: string, input: CreateTaskInput): Promise<TaskDto> {
  const body: Record<string, unknown> = { title: input.title };
  if (input.notes) body.notes = input.notes;
  if (input.due) body.due = dueToGoogle(input.due);
  const query: Record<string, string> = {};
  if (input.parentId) query.parent = input.parentId;
  const created = (await request('POST', taskPath(listId), accessToken, { query, body })) as GoogleTask;
  return toTaskDto(listId, created);
}

/**
 * tasks.patch with the fields sent, plus the cascade the API does not do:
 * completing a parent completes its pending subtasks, and un-completing a
 * subtask of a completed parent un-completes the parent. Un-completing a
 * parent leaves its subtasks as they are.
 */
export async function updateTask(
  accessToken: string,
  listId: string,
  taskId: string,
  changes: UpdateTaskChanges,
): Promise<TaskDto> {
  const patch: Record<string, unknown> = {};
  if (changes.title !== undefined) patch.title = changes.title;
  if (changes.notes !== undefined) patch.notes = changes.notes;
  if (changes.due !== undefined) patch.due = changes.due === null ? null : dueToGoogle(changes.due);
  if (changes.completed !== undefined) Object.assign(patch, completionPatch(changes.completed));

  const updated = await patchTask(accessToken, listId, taskId, patch);

  if (changes.completed === true && !updated.parent) {
    const pendingChildren = childrenOf(await listTasks(accessToken, listId), taskId).filter((task) => !task.completed);
    await Promise.all(pendingChildren.map((child) => patchTask(accessToken, listId, child.id, completionPatch(true))));
  } else if (changes.completed === false && updated.parent) {
    const parent = (await request('GET', taskPath(listId, updated.parent), accessToken)) as GoogleTask;
    if (parent.status === 'completed') await patchTask(accessToken, listId, parent.id, completionPatch(false));
  }

  return toTaskDto(listId, updated);
}

/** Deletes the subtasks first, so the parent never leaves orphans behind. */
export async function deleteTask(accessToken: string, listId: string, taskId: string): Promise<void> {
  const children = childrenOf(await listTasks(accessToken, listId), taskId);
  await Promise.all(children.map((child) => request('DELETE', taskPath(listId, child.id), accessToken)));
  await request('DELETE', taskPath(listId, taskId), accessToken);
}

/**
 * tasks.move to just after `previousId` (null = top) in the destination list.
 * When the list changes, any subtask Google left behind in the source list is
 * moved after it, under the same parent and in the same order.
 */
export async function moveTask(
  accessToken: string,
  listId: string,
  taskId: string,
  destinationListId: string,
  previousId: string | null,
): Promise<TaskDto> {
  const changesList = destinationListId !== listId;
  const query: Record<string, string> = {};
  if (previousId) query.previous = previousId;
  if (changesList) query.destinationTasklist = destinationListId;

  const moved = (await request('POST', `${taskPath(listId, taskId)}/move`, accessToken, { query })) as GoogleTask;

  if (changesList) {
    const leftBehind = childrenOf(await listTasks(accessToken, listId), taskId);
    let previousChild: string | null = null;
    // One by one: each move goes after the previous one to keep the order.
    for (const child of leftBehind) {
      const childQuery: Record<string, string> = { parent: moved.id, destinationTasklist: destinationListId };
      if (previousChild) childQuery.previous = previousChild;
      const movedChild = (await request('POST', `${taskPath(listId, child.id)}/move`, accessToken, {
        query: childQuery,
      })) as GoogleTask;
      previousChild = movedChild.id;
    }
  }

  return toTaskDto(destinationListId, moved);
}
