// Vite plugin exposing a Notion notes database over same-origin routes
// (spec 17). Registered for both `vite` (dev) and `vite preview`. The
// integration token comes from .env via loadEnv and stays in this Node
// process. Localhost only, like /api/calendar and /api/tasks:
//
//   GET  /api/notes/board   NotesBoardDto with the schema labels and every note
//   POST /api/notes/create  { title, content, labels, pinned } → 201 NoteDto
//   POST /api/notes/update  { id, title?, content?, labels?, pinned?, archived? } → 200 NoteDto
//   POST /api/notes/delete  { id } → 204 (the page goes to Notion's trash)
//
// Errors: 403 non-local request or a POST from another site, 503 not configured,
// 409 { reason: 'schema', missing } when a required property is missing,
// 400 invalid body (JSON, ≤ 256 KB, text over 200 000 characters, unknown
// label), 502 { error } Notion / network failure.

import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Connect, Plugin } from 'vite';
import { isLocalRequest, isSameOriginPost } from './localRequest.ts';
import {
  createNotionNotesClient,
  exceedsTextLimit,
  NoteInputError,
  NotesSchemaError,
  type NewNoteInput,
  type NoteChangesInput,
  type NotionConfig,
  type NotionNotesClient,
} from './notionNotesApi.ts';

const DATABASE_ID_PATTERN = /^[0-9a-f]{32}$/i;
const MAX_BODY_BYTES = 256 * 1024;

const ROUTES: Record<string, string> = {
  board: 'GET',
  create: 'POST',
  update: 'POST',
  delete: 'POST',
};

function readConfig(env: Record<string, string>): NotionConfig | null {
  const token = env.NOTION_TOKEN?.trim() ?? '';
  const databaseId = (env.NOTION_DATABASE_ID?.trim() ?? '').replace(/-/g, '');
  if (token === '' || databaseId === '') return null;
  if (!DATABASE_ID_PATTERN.test(databaseId)) {
    console.warn('[notes] NOTION_DATABASE_ID must be 32 hex characters (with or without dashes); notes disabled');
    return null;
  }
  return { token, databaseId };
}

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

function requireId(body: Record<string, unknown>): string {
  const value = body.id;
  if (typeof value !== 'string' || value.trim() === '') throw new InvalidBodyError('Invalid id');
  return value;
}

function optionalText(body: Record<string, unknown>, field: 'title' | 'content'): string | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'string') throw new InvalidBodyError(`Invalid ${field}`);
  if (exceedsTextLimit(value)) throw new InvalidBodyError(`The ${field} is too long`);
  return value;
}

function optionalBoolean(body: Record<string, unknown>, field: 'pinned' | 'archived'): boolean | undefined {
  const value = body[field];
  if (value === undefined) return undefined;
  if (typeof value !== 'boolean') throw new InvalidBodyError(`Invalid ${field}`);
  return value;
}

function optionalLabels(body: Record<string, unknown>): string[] | undefined {
  const value: unknown = body.labels;
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((name) => typeof name !== 'string' || name === '')) {
    throw new InvalidBodyError('Invalid labels');
  }
  return [...new Set(value as string[])];
}

function parseCreate(body: Record<string, unknown>): NewNoteInput {
  const title = optionalText(body, 'title');
  const content = optionalText(body, 'content');
  const labels = optionalLabels(body);
  const pinned = optionalBoolean(body, 'pinned');
  if (title === undefined) throw new InvalidBodyError('Invalid title');
  if (content === undefined) throw new InvalidBodyError('Invalid content');
  if (labels === undefined) throw new InvalidBodyError('Invalid labels');
  if (pinned === undefined) throw new InvalidBodyError('Invalid pinned');
  return { title, content, labels, pinned };
}

function parseUpdate(body: Record<string, unknown>): { id: string; changes: NoteChangesInput } {
  const changes: NoteChangesInput = {};
  const title = optionalText(body, 'title');
  if (title !== undefined) changes.title = title;
  const content = optionalText(body, 'content');
  if (content !== undefined) changes.content = content;
  const labels = optionalLabels(body);
  if (labels !== undefined) changes.labels = labels;
  const pinned = optionalBoolean(body, 'pinned');
  if (pinned !== undefined) changes.pinned = pinned;
  const archived = optionalBoolean(body, 'archived');
  if (archived !== undefined) changes.archived = archived;
  if (Object.keys(changes).length === 0) throw new InvalidBodyError('Nothing to update');
  return { id: requireId(body), changes };
}

// Same helper as calendarPlugin.ts.
function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

async function run(res: ServerResponse, action: string, task: () => Promise<void>) {
  try {
    await task();
  } catch (error) {
    if (error instanceof NotesSchemaError) {
      sendJson(res, 409, { error: error.message, reason: 'schema', missing: error.missing });
      return;
    }
    if (error instanceof NoteInputError) {
      sendJson(res, 400, { error: error.message });
      return;
    }
    const message = (error as Error).message;
    console.error(`[notes] ${action} failed: ${message}`);
    sendJson(res, 502, { error: message });
  }
}

function handle(route: string, req: IncomingMessage, res: ServerResponse, client: NotionNotesClient) {
  if (route === 'board') {
    void run(res, 'board', async () => {
      sendJson(res, 200, await client.fetchBoard());
    });
    return;
  }
  void handleMutation(route, req, res, client);
}

async function handleMutation(route: string, req: IncomingMessage, res: ServerResponse, client: NotionNotesClient) {
  let task: () => Promise<void>;
  try {
    const body = await readJsonBody(req);
    switch (route) {
      case 'create': {
        const input = parseCreate(body);
        task = async () => sendJson(res, 201, await client.createNote(input));
        break;
      }
      case 'update': {
        const { id, changes } = parseUpdate(body);
        task = async () => sendJson(res, 200, await client.updateNote(id, changes));
        break;
      }
      case 'delete': {
        const id = requireId(body);
        task = async () => {
          await client.trashNote(id);
          res.statusCode = 204;
          res.end();
        };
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
  await run(res, route, task);
}

export function notesPlugin(env: Record<string, string>): Plugin {
  const config = readConfig(env);
  const client = config ? createNotionNotesClient(config) : null;

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    const pathname = (req.url ?? '').split('?')[0];
    const match = /^\/api\/notes\/(.+?)\/?$/.exec(pathname);
    if (!match) {
      next();
      return;
    }
    const route = match[1];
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
    if (!isLocalRequest(req)) {
      sendJson(res, 403, { error: 'Notes are only available on localhost' });
      return;
    }
    if (method === 'POST' && !isSameOriginPost(req)) {
      sendJson(res, 403, { error: 'Only the dashboard can change notes' });
      return;
    }
    if (!client) {
      sendJson(res, 503, { error: 'Notion not configured' });
      return;
    }
    handle(route, req, res, client);
  };

  return {
    name: 'notion-notes',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
