// Google Tasks (spec 15): the "Debo" / "Debería" / "Podría" lists.
export type TaskListKey = 'debo' | 'deberia' | 'podria';

export interface Task {
  id: string;
  listId: string;
  title: string; // may be empty: shown as "(No title)", never written as such
  notes: string; // '' when there are none
  due: string | null; // 'YYYY-MM-DD', local date
  completed: boolean;
  completedAt: string | null; // ISO, only to sort the Completed section
  parentId: string | null; // null = top level
  position: string; // Google's order, compared as strings
  webViewLink: string | null;
}

export interface TaskList {
  key: TaskListKey;
  name: string; // Google's name, or the expected one when it does not exist
  id: string | null; // null = not found in Google Tasks
  tasks: Task[]; // all of them, pending and completed, flat
}

export type TasksStatus =
  | 'loading' | 'not-configured' | 'local-only' | 'signed-out' | 'needs-scope' | 'ready';

// DTOs of /api/tasks (same shape as Task / TaskList)
export type TaskDto = Task;
export interface TaskBoardDto {
  lists: TaskList[]; // always 3, in debo / deberia / podria order
}

// New task from the create panel; subtasks are titles, in display order
export interface NewTask {
  title: string;
  notes?: string;
  due?: string | null;
  subtasks?: string[];
}

export interface TaskChanges {
  title?: string;
  notes?: string;
  due?: string | null; // null clears the date
  completed?: boolean;
}
