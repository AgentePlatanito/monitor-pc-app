// /api/tasks routes (spec 15). Served by calendarPlugin.ts, which owns the
// Google token, and localhost only like /api/calendar:
//
//   GET  /api/tasks/board   TaskBoardDto with the three lists and their tasks
//   POST /api/tasks/create  { listId, title, notes?, due?, parentId? } → 201 TaskDto
//   POST /api/tasks/update  { listId, taskId, title?, notes?, due?, completed? } → 200 TaskDto
//   POST /api/tasks/delete  { listId, taskId } → 204 (subtasks first)
//   POST /api/tasks/move    { listId, taskId, destinationListId, previousId } → 200 TaskDto
//
// Errors: 403 non-local request or a POST from another site, 503 not configured,
// 401 { reason: 'signed-out' } without a token, 401 { reason: 'scope' } when
// the Tasks scope was not granted, 400 invalid body (JSON, ≤ 64 KB),
// 502 { error } Google / network failure.

import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createTask,
  deleteTask,
  fetchTaskBoard,
  moveTask,
  TasksApiError,
  updateTask,
  type CreateTaskInput,
  type UpdateTaskChanges,
} from './googleTasksApi.ts';
import { isSameOriginPost } from './localRequest.ts';

const MAX_BODY_BYTES = 64 * 1024;
const DUE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface TasksRouteContext {
  isLocalRequest: (req: IncomingMessage) => boolean;
  isConfigured: boolean;
  isSignedIn: () => boolean;
  tasksGranted: () => boolean;
  /** Resolves null when the account got disconnected (revoked refresh token). */
  getAccessToken: () => Promise<string | null>;
}

const ROUTES: Record<string, string> = {
  board: 'GET',
  create: 'POST',
  update: 'POST',
  delete: 'POST',
  move: 'POST',
};

class InvalidBodyError extends Error {}

/** Reads a JSON object body of at most MAX_BODY_BYTES; throws InvalidBodyError otherwise. */
function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let tooLarge = false;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) tooLarge = true;
      else chunks.push(chunk);
    });
    req.on('error', () => reject(new InvalidBodyError('Body could not be read')));
    req.on('end', () => {
      if (tooLarge) {
        reject(new InvalidBodyError('Body too large'));
        return;
      }
      try {
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Error();
        resolve(body as Record<string, unknown>);
      } catch {
        reject(new InvalidBodyError('Body must be a JSON object'));
      }
    });
  });
}

function requireId(body: Record<string, unknown>, field: string): string {
  const value = body[field];
  if (typeof value !== 'string' || value.trim() === '') throw new InvalidBodyError(`Invalid ${field}`);
  return value;
}

function optionalString(body: Record<string, unknown>, field: string): string | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new InvalidBodyError(`Invalid ${field}`);
  return value;
}

function optionalDue(body: Record<string, unknown>, allowNull: boolean): string | null | undefined {
  const value = body.due;
  if (value === undefined) return undefined;
  if (value === null && allowNull) return null;
  if (typeof value !== 'string' || !DUE_PATTERN.test(value)) throw new InvalidBodyError('Invalid due');
  return value;
}

function parseCreate(body: Record<string, unknown>): { listId: string; input: CreateTaskInput } {
  const title = optionalString(body, 'title');
  if (title === undefined || title.trim() === '') throw new InvalidBodyError('Invalid title');
  const input: CreateTaskInput = { title };
  const notes = optionalString(body, 'notes');
  if (notes) input.notes = notes;
  const due = optionalDue(body, false);
  if (due) input.due = due;
  if (body.parentId !== undefined) input.parentId = requireId(body, 'parentId');
  return { listId: requireId(body, 'listId'), input };
}

function parseUpdate(body: Record<string, unknown>): { listId: string; taskId: string; changes: UpdateTaskChanges } {
  const changes: UpdateTaskChanges = {};
  const title = optionalString(body, 'title');
  if (title !== undefined) changes.title = title;
  const notes = optionalString(body, 'notes');
  if (notes !== undefined) changes.notes = notes;
  const due = optionalDue(body, true);
  if (due !== undefined) changes.due = due;
  if (body.completed !== undefined) {
    if (typeof body.completed !== 'boolean') throw new InvalidBodyError('Invalid completed');
    changes.completed = body.completed;
  }
  if (Object.keys(changes).length === 0) throw new InvalidBodyError('Nothing to update');
  return { listId: requireId(body, 'listId'), taskId: requireId(body, 'taskId'), changes };
}

function parseMove(body: Record<string, unknown>) {
  if (body.previousId !== null && typeof body.previousId !== 'string') throw new InvalidBodyError('Invalid previousId');
  return {
    listId: requireId(body, 'listId'),
    taskId: requireId(body, 'taskId'),
    destinationListId: requireId(body, 'destinationListId'),
    previousId: body.previousId === null ? null : requireId(body, 'previousId'),
  };
}

// Same helper as calendarPlugin.ts.
function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

function sendSignedOut(res: ServerResponse) {
  sendJson(res, 401, { error: 'Not signed in', reason: 'signed-out' });
}

function sendMissingScope(res: ServerResponse) {
  sendJson(res, 401, { error: 'Tasks permission missing', reason: 'scope' });
}

async function runWithToken(
  ctx: TasksRouteContext,
  res: ServerResponse,
  action: string,
  run: (accessToken: string) => Promise<void>,
) {
  try {
    const accessToken = await ctx.getAccessToken();
    if (!accessToken) {
      sendSignedOut(res);
      return;
    }
    await run(accessToken);
  } catch (error) {
    if (error instanceof TasksApiError && error.insufficientScope) {
      sendMissingScope(res);
      return;
    }
    const message = (error as Error).message;
    console.error(`[tasks] ${action} failed: ${message}`);
    sendJson(res, 502, { error: message });
  }
}

/** Handles /api/tasks/<route>; `route` is the part after /api/tasks/. */
export function handleTasksRequest(route: string, req: IncomingMessage, res: ServerResponse, ctx: TasksRouteContext) {
  const method = ROUTES[route];
  if (!method) {
    sendJson(res, 404, { error: 'Not found' });
    return;
  }
  if (req.method !== method) {
    res.setHeader('Allow', method);
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!ctx.isLocalRequest(req)) {
    sendJson(res, 403, { error: 'Tasks are only available on localhost' });
    return;
  }
  if (method === 'POST' && !isSameOriginPost(req)) {
    sendJson(res, 403, { error: 'Only the dashboard can change tasks' });
    return;
  }
  if (!ctx.isConfigured) {
    sendJson(res, 503, { error: 'Google not configured' });
    return;
  }
  if (!ctx.isSignedIn()) {
    sendSignedOut(res);
    return;
  }
  if (!ctx.tasksGranted()) {
    sendMissingScope(res);
    return;
  }

  if (route === 'board') {
    void runWithToken(ctx, res, 'board', async (accessToken) => {
      sendJson(res, 200, await fetchTaskBoard(accessToken));
    });
    return;
  }
  void handleMutation(route, req, res, ctx);
}

async function handleMutation(route: string, req: IncomingMessage, res: ServerResponse, ctx: TasksRouteContext) {
  let run: (accessToken: string) => Promise<void>;
  try {
    const body = await readJsonBody(req);
    switch (route) {
      case 'create': {
        const { listId, input } = parseCreate(body);
        run = async (accessToken) => sendJson(res, 201, await createTask(accessToken, listId, input));
        break;
      }
      case 'update': {
        const { listId, taskId, changes } = parseUpdate(body);
        run = async (accessToken) => sendJson(res, 200, await updateTask(accessToken, listId, taskId, changes));
        break;
      }
      case 'delete': {
        const listId = requireId(body, 'listId');
        const taskId = requireId(body, 'taskId');
        run = async (accessToken) => {
          await deleteTask(accessToken, listId, taskId);
          res.statusCode = 204;
          res.end();
        };
        break;
      }
      case 'move': {
        const { listId, taskId, destinationListId, previousId } = parseMove(body);
        run = async (accessToken) =>
          sendJson(res, 200, await moveTask(accessToken, listId, taskId, destinationListId, previousId));
        break;
      }
      default:
        sendJson(res, 404, { error: 'Not found' });
        return;
    }
  } catch (error) {
    if (error instanceof InvalidBodyError) {
      sendJson(res, 400, { error: error.message });
      return;
    }
    throw error;
  }
  await runWithToken(ctx, res, route, run);
}
