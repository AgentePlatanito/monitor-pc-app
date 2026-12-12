import { useCallback, useEffect, useRef, useState } from 'react';
import { TASKS_ERROR_TOAST_MS, TASKS_REFRESH_INTERVAL_MS } from '../constants/tasks';
import { fetchCalendarStatus, signOutCalendar } from '../services/calendarApi';
import {
  createTaskRequest,
  deleteTaskRequest,
  fetchTaskBoard,
  moveTaskRequest,
  TASKS_AUTH_START_URL,
  TasksHttpError,
  updateTaskRequest,
} from '../services/tasksApi';
import type { NewTask, Task, TaskChanges, TaskList, TasksStatus } from '../types/tasks';

export interface CreateTaskProgress {
  parentId?: string; // parent already created in a previous attempt whose subtasks failed partway
}

export type CreateTaskResult =
  | { ok: true }
  | { ok: false; parentId: string | null; remainingSubtasks: string[] };

export interface GoogleTasksState {
  status: TasksStatus;
  lists: TaskList[];
  isRefreshing: boolean;
  isOffline: boolean; // the last refresh failed and earlier data is still shown
  loadError: boolean; // the load failed and there is no earlier data
  busyTaskId: string | null; // mutation in progress (null = none)
  error: string | null; // failed board mutation notice, cleared after TASKS_ERROR_TOAST_MS
  refresh: () => void;
  signIn: () => void; // → /api/calendar/auth/start?return=tasks
  signOut: () => void;
  createTask: (listId: string, task: NewTask, progress?: CreateTaskProgress) => Promise<CreateTaskResult>;
  saveTask: (task: Task, changes: TaskChanges) => Promise<boolean>;
  removeTask: (task: Task) => Promise<boolean>;
  updateTask: (task: Task, changes: TaskChanges) => Promise<void>;
  addSubtask: (listId: string, parentId: string, title: string) => Promise<void>;
  moveTask: (task: Task, destinationListId: string, previousId: string | null) => Promise<void>;
}

/** busyTaskId while creating a top-level task, which has no id yet. */
function creatingTaskId(listId: string): string {
  return `create:${listId}`;
}

// Connection and board of the Tasks mode (spec 15). Loads on mount, every
// TASKS_REFRESH_INTERVAL_MS and on manual refresh. Mutations wait for Google
// (no optimistic UI), run one at a time and reload the whole board afterwards,
// whether they succeed or fail.
export function useGoogleTasks(): GoogleTasksState {
  const [status, setStatus] = useState<TasksStatus>('loading');
  const [lists, setLists] = useState<TaskList[]>([]);
  const [isRefreshing, setIsRefreshing] = useState(true); // the mount load
  const [isOffline, setIsOffline] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const syncIdRef = useRef(0); // only the latest sync may write state
  const hasDataRef = useRef(false);
  const busyRef = useRef(false); // synchronous guard: one mutation at a time

  const clearLists = useCallback(() => {
    hasDataRef.current = false;
    setLists([]);
    setIsOffline(false);
    setLoadError(false);
  }, []);

  const markLoadFailure = useCallback(() => {
    if (hasDataRef.current) setIsOffline(true);
    else setLoadError(true);
    setStatus('ready');
  }, []);

  // Drops any in-flight sync: only the latest one may write state
  const invalidateSync = useCallback(() => {
    syncIdRef.current++;
  }, []);

  // Callers set isRefreshing to true before calling it
  const sync = useCallback(async () => {
    const syncId = ++syncIdRef.current;
    const isStale = () => syncId !== syncIdRef.current;
    try {
      let session;
      try {
        session = await fetchCalendarStatus();
      } catch (loadFailure) {
        if (isStale()) return;
        console.error('Tasks status failed:', loadFailure);
        markLoadFailure();
        return;
      }
      if (isStale()) return;

      let nextStatus: TasksStatus | null = null;
      if (!session.configured) nextStatus = 'not-configured';
      else if (!session.isLocal) nextStatus = 'local-only';
      else if (!session.email) nextStatus = 'signed-out';
      else if (!session.tasksGranted) nextStatus = 'needs-scope';
      if (nextStatus) {
        clearLists();
        setStatus(nextStatus);
        return;
      }

      try {
        const loaded = await fetchTaskBoard();
        if (isStale()) return;
        hasDataRef.current = true;
        setLists(loaded);
        setIsOffline(false);
        setLoadError(false);
        setStatus('ready');
      } catch (loadFailure) {
        if (isStale()) return;
        if (loadFailure instanceof TasksHttpError && loadFailure.status === 401) {
          clearLists();
          setStatus(loadFailure.reason === 'scope' ? 'needs-scope' : 'signed-out');
        } else if (loadFailure instanceof TasksHttpError && loadFailure.status === 403) {
          clearLists();
          setStatus('local-only');
        } else {
          console.error('Tasks board failed:', loadFailure);
          markLoadFailure();
        }
      }
    } finally {
      if (!isStale()) setIsRefreshing(false);
    }
  }, [clearLists, markLoadFailure]);

  // Mount and every TASKS_REFRESH_INTERVAL_MS
  useEffect(() => {
    void sync();
    const intervalId = setInterval(() => {
      setIsRefreshing(true);
      void sync();
    }, TASKS_REFRESH_INTERVAL_MS);
    return () => {
      clearInterval(intervalId);
      invalidateSync(); // drop the in-flight sync on unmount
    };
  }, [sync, invalidateSync]);

  // The mutation notice closes by itself
  useEffect(() => {
    if (!error) return;
    const timeoutId = setTimeout(() => setError(null), TASKS_ERROR_TOAST_MS);
    return () => clearTimeout(timeoutId);
  }, [error]);

  const refresh = useCallback(() => {
    setIsRefreshing(true);
    void sync();
  }, [sync]);

  const signIn = useCallback(() => {
    window.location.assign(TASKS_AUTH_START_URL);
  }, []);

  const signOut = useCallback(() => {
    void (async () => {
      try {
        await signOutCalendar();
      } catch (signOutFailure) {
        console.error('Tasks sign out failed:', signOutFailure);
      }
      invalidateSync(); // an in-flight load must not bring the tasks back
      setIsRefreshing(false);
      clearLists();
      setStatus('signed-out');
    })();
  }, [clearLists, invalidateSync]);

  // Runs one board-level mutation (checkbox, quick subtask, drag & drop), then
  // reloads the board and shows `.tasks-toast` on failure.
  const mutate = useCallback(
    async (busyId: string, failureMessage: string, run: () => Promise<unknown>) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBusyTaskId(busyId);
      setError(null);
      try {
        await run();
      } catch (mutationFailure) {
        console.error(`${failureMessage}:`, mutationFailure);
        setError(failureMessage);
      }
      setIsRefreshing(true);
      await sync();
      busyRef.current = false;
      setBusyTaskId(null);
    },
    [sync],
  );

  // Panel-driven creation: creates the parent (unless already created on a
  // previous attempt) and then its subtasks in reverse order (Google prepends
  // each new subtask). Never triggers `.tasks-toast`; returns partial progress
  // so Retry never duplicates the parent task.
  const createTask = useCallback(
    async (listId: string, task: NewTask, progress?: CreateTaskProgress): Promise<CreateTaskResult> => {
      const subtasks = task.subtasks ?? [];
      if (busyRef.current) {
        return { ok: false, parentId: progress?.parentId ?? null, remainingSubtasks: subtasks };
      }
      busyRef.current = true;
      setBusyTaskId(progress?.parentId ?? creatingTaskId(listId));
      setError(null);

      let parentId = progress?.parentId ?? null;
      let remainingCount = subtasks.length;
      let wroteAnything = false;

      try {
        if (!parentId) {
          const created = await createTaskRequest(listId, task);
          parentId = created.id;
          wroteAnything = true;
        }
        for (let index = subtasks.length - 1; index >= 0; index--) {
          await createTaskRequest(listId, { title: subtasks[index] }, parentId);
          wroteAnything = true;
          remainingCount = index;
        }
      } catch (creationFailure) {
        console.error("Couldn't create the task:", creationFailure);
        if (wroteAnything) {
          setIsRefreshing(true);
          await sync();
        }
        busyRef.current = false;
        setBusyTaskId(null);
        return { ok: false, parentId, remainingSubtasks: subtasks.slice(0, remainingCount) };
      }

      setIsRefreshing(true);
      await sync();
      busyRef.current = false;
      setBusyTaskId(null);
      return { ok: true };
    },
    [sync],
  );

  // Panel-driven save & delete: errors are reported inline in TaskEditPanel
  // instead of `.tasks-toast`.
  const runPanelAction = useCallback(
    async (busyId: string, failureLabel: string, reloadOnFailure: boolean, run: () => Promise<unknown>): Promise<boolean> => {
      if (busyRef.current) return false;
      busyRef.current = true;
      setBusyTaskId(busyId);
      setError(null);
      let succeeded = false;
      try {
        await run();
        succeeded = true;
      } catch (mutationFailure) {
        console.error(`${failureLabel}:`, mutationFailure);
      }
      if (succeeded || reloadOnFailure) {
        setIsRefreshing(true);
        await sync();
      }
      busyRef.current = false;
      setBusyTaskId(null);
      return succeeded;
    },
    [sync],
  );

  const saveTask = useCallback(
    (task: Task, changes: TaskChanges) =>
      runPanelAction(task.id, "Couldn't save the task", false, () => updateTaskRequest(task, changes)),
    [runPanelAction],
  );

  const removeTask = useCallback(
    (task: Task) => runPanelAction(task.id, "Couldn't delete the task", true, () => deleteTaskRequest(task)),
    [runPanelAction],
  );

  const updateTask = useCallback(
    (task: Task, changes: TaskChanges) =>
      mutate(task.id, "Couldn't save the task", () => updateTaskRequest(task, changes)),
    [mutate],
  );

  const addSubtask = useCallback(
    (listId: string, parentId: string, title: string) =>
      mutate(parentId, "Couldn't create the task", () => createTaskRequest(listId, { title }, parentId)),
    [mutate],
  );

  const moveTask = useCallback(
    (task: Task, destinationListId: string, previousId: string | null) =>
      mutate(task.id, "Couldn't move the task", () => moveTaskRequest(task, destinationListId, previousId)),
    [mutate],
  );

  return {
    status,
    lists,
    isRefreshing,
    isOffline,
    loadError,
    busyTaskId,
    error,
    refresh,
    signIn,
    signOut,
    createTask,
    saveTask,
    removeTask,
    updateTask,
    addSubtask,
    moveTask,
  };
}
