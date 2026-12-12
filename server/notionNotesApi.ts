// Notion API client for the Notes section (spec 17): the database's first
// data source, its schema (the `Label` options and the required properties),
// the notes query, the DTO sent to the browser and the writes (create,
// update, trash). Only fetch, no SDK.
//
// Title and content are read as plain text: the `plain_text` of every rich
// text segment, concatenated. Notion's formatting is not shown. They are
// written back as plain text too, which replaces any formatting the property
// had in Notion (only sent when the text changed).

const API_BASE = 'https://api.notion.com/v1';
const NOTION_VERSION = '2025-09-03';
export const NOTION_API_TIMEOUT_MS = 10_000;
const PROPS = { title: 'Title', content: 'Content', labels: 'Label', pinned: 'Fixed', archived: 'Archived' } as const;
const RICH_TEXT_CHUNK = 2000; // characters per segment (Notion's limit)
const MAX_CHUNKS = 100; // → 200 000 characters
const QUERY_PAGE_SIZE = 100;
const MAX_QUERY_PAGES = 10; // 10 × 100 = 1000 notes
// Page objects return at most 25 segments per title / rich text property; a
// longer one is read again from the page property endpoint.
const PAGE_PROPERTY_SEGMENT_LIMIT = 25;

// Same shapes as src/types/notes.ts; the server keeps its own copy because it
// is compiled by tsconfig.node.json.
export type NotionColor =
  | 'default' | 'gray' | 'brown' | 'orange' | 'yellow'
  | 'green' | 'blue' | 'purple' | 'pink' | 'red';

export interface NoteLabelDto {
  name: string;
  color: NotionColor;
}

export interface NoteDto {
  id: string;
  title: string; // plain text, may be ''
  content: string; // plain text with '\n'
  labels: string[]; // names, in Notion's order
  pinned: boolean; // `fixed`
  archived: boolean; // `archived`
  createdTime: string; // ISO 8601
  lastEditedTime: string; // ISO 8601
  url: string;
}

export interface NotesBoardDto {
  labels: NoteLabelDto[]; // `Label` options, in schema order
  notes: NoteDto[];
}

export interface NewNoteInput {
  title: string;
  content: string;
  labels: string[];
  pinned: boolean;
}

export type NoteChangesInput = Partial<NewNoteInput> & { archived?: boolean };

interface ResolvedProps {
  title: string;
  content: string;
  labels: string;
  pinned: string;
  archived: string;
}

const NOTION_COLORS: ReadonlySet<string> = new Set<NotionColor>([
  'default', 'gray', 'brown', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'red',
]);

const EXPECTED_PROPS: ReadonlyArray<{ key: keyof ResolvedProps; canonical: string; type: string }> = [
  { key: 'title', canonical: PROPS.title, type: 'title' },
  { key: 'content', canonical: PROPS.content, type: 'rich_text' },
  { key: 'labels', canonical: PROPS.labels, type: 'multi_select' },
  { key: 'pinned', canonical: PROPS.pinned, type: 'checkbox' },
  { key: 'archived', canonical: PROPS.archived, type: 'checkbox' },
];

export class NotionApiError extends Error {
  /** HTTP status from Notion, or null for a network failure. */
  readonly status: number | null;

  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'NotionApiError';
    this.status = status;
  }
}

/** One or more of the required properties is missing or has another type. */
export class NotesSchemaError extends Error {
  readonly missing: string[];

  constructor(missing: string[]) {
    super(`Missing properties in Notion: ${missing.join(', ')}`);
    this.name = 'NotesSchemaError';
    this.missing = missing;
  }
}

/** The request asks for something Notion must not get (an unknown label). */
export class NoteInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NoteInputError';
  }
}

export interface NotionConfig {
  token: string;
  databaseId: string;
}

interface RichTextSegment {
  plain_text?: string;
}

interface SchemaProperty {
  id: string;
  type: string;
  multi_select?: { options?: { name: string; color?: string }[] };
}

interface DataSource {
  properties?: Record<string, SchemaProperty>;
}

interface PageProperty {
  id: string;
  type: string;
  title?: RichTextSegment[];
  rich_text?: RichTextSegment[];
  multi_select?: { name: string }[];
  checkbox?: boolean;
}

interface NotionPage {
  object: 'page';
  id: string;
  created_time: string;
  last_edited_time: string;
  url: string;
  properties: Record<string, PageProperty>;
}

interface QueryResponse {
  results: (NotionPage | { object: string })[];
  has_more: boolean;
  next_cursor: string | null;
}

interface PropertyItemList {
  results: { title?: RichTextSegment; rich_text?: RichTextSegment }[];
  has_more: boolean;
  next_cursor: string | null;
}

async function request(
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  token: string,
  options: { query?: Record<string, string>; body?: unknown } = {},
): Promise<unknown> {
  const url = new URL(`${API_BASE}${path}`);
  if (options.query) url.search = new URLSearchParams(options.query).toString();
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    'Notion-Version': NOTION_VERSION,
  };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';

  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: AbortSignal.timeout(NOTION_API_TIMEOUT_MS),
    });
  } catch (error) {
    throw new NotionApiError(`Notion request failed: ${(error as Error).message}`);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // 404 is what Notion answers when the database exists but was never
    // connected to the integration ("Connections" in Notion)
    const detail =
      response.status === 404
        ? 'Share the database with the integration'
        : ((body as { message?: string } | null)?.message ?? '');
    throw new NotionApiError(
      `Notion responded ${response.status}${detail ? `: ${detail}` : ''}`,
      response.status,
    );
  }
  return body;
}

function plainText(segments: RichTextSegment[] | undefined): string {
  return (segments ?? []).map((segment) => segment.plain_text ?? '').join('');
}

/**
 * Splits `text` into segments of at most RICH_TEXT_CHUNK UTF-16 units, never
 * between the two halves of a surrogate pair (emoji).
 */
function chunkText(text: string): string[] {
  const chunks: string[] = [];
  let start = 0;
  while (start < text.length) {
    let end = Math.min(start + RICH_TEXT_CHUNK, text.length);
    const last = text.charCodeAt(end - 1);
    if (end < text.length && last >= 0xd800 && last <= 0xdbff) end--;
    chunks.push(text.slice(start, end));
    start = end;
  }
  return chunks;
}

/** More than MAX_CHUNKS segments (200 000 characters): Notion would refuse it. */
export function exceedsTextLimit(text: string): boolean {
  return chunkText(text).length > MAX_CHUNKS;
}

function toRichText(text: string): { type: 'text'; text: { content: string } }[] {
  return chunkText(text).map((content) => ({ type: 'text', text: { content } }));
}

/** Notion `properties` for the given fields; only the ones present are written. */
function toProperties(changes: NoteChangesInput, resolvedProps: ResolvedProps = PROPS): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  if (changes.title !== undefined) properties[resolvedProps.title] = { title: toRichText(changes.title) };
  if (changes.content !== undefined) properties[resolvedProps.content] = { rich_text: toRichText(changes.content) };
  if (changes.labels !== undefined) {
    properties[resolvedProps.labels] = { multi_select: changes.labels.map((name) => ({ name })) };
  }
  if (changes.pinned !== undefined) properties[resolvedProps.pinned] = { checkbox: changes.pinned };
  if (changes.archived !== undefined) properties[resolvedProps.archived] = { checkbox: changes.archived };
  return properties;
}

function asColor(color: string | undefined): NotionColor {
  return color && NOTION_COLORS.has(color) ? (color as NotionColor) : 'default';
}

/** Every segment of a title / rich text property, read from the page property endpoint. */
async function fetchFullText(token: string, pageId: string, propertyId: string): Promise<string> {
  const segments: RichTextSegment[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_QUERY_PAGES; page++) {
    const query: Record<string, string> = { page_size: String(QUERY_PAGE_SIZE) };
    if (cursor) query.start_cursor = cursor;
    const list = (await request(
      'GET',
      `/pages/${encodeURIComponent(pageId)}/properties/${encodeURIComponent(propertyId)}`,
      token,
      { query },
    )) as PropertyItemList;
    for (const item of list.results) {
      const segment = item.title ?? item.rich_text;
      if (segment) segments.push(segment);
    }
    if (!list.has_more || !list.next_cursor) break;
    cursor = list.next_cursor;
  }
  return plainText(segments);
}

async function readText(token: string, page: NotionPage, property: PageProperty | undefined): Promise<string> {
  const segments = property?.title ?? property?.rich_text;
  if (!property || !segments) return '';
  if (segments.length < PAGE_PROPERTY_SEGMENT_LIMIT) return plainText(segments);
  return fetchFullText(token, page.id, property.id);
}

export async function toNoteDto(
  token: string,
  page: NotionPage,
  resolvedProps: ResolvedProps = PROPS,
): Promise<NoteDto> {
  const props = page.properties;
  return {
    id: page.id,
    title: await readText(token, page, props[resolvedProps.title]),
    content: await readText(token, page, props[resolvedProps.content]),
    labels: (props[resolvedProps.labels]?.multi_select ?? []).map((option) => option.name),
    pinned: props[resolvedProps.pinned]?.checkbox === true,
    archived: props[resolvedProps.archived]?.checkbox === true,
    createdTime: page.created_time,
    lastEditedTime: page.last_edited_time,
    url: page.url,
  };
}

/**
 * Talks to one Notion database. Its first data source id is resolved on first
 * use and kept in memory.
 */
export function createNotionNotesClient(config: NotionConfig) {
  let dataSourceId: string | null = null;

  async function getDataSourceId(): Promise<string> {
    if (dataSourceId) return dataSourceId;
    const database = (await request('GET', `/databases/${encodeURIComponent(config.databaseId)}`, config.token)) as {
      data_sources?: { id: string }[];
    };
    const first = database.data_sources?.[0]?.id;
    if (!first) throw new NotionApiError('The Notion database has no data source');
    dataSourceId = first;
    return first;
  }

  /** Runs `run` with the data source id; a 404 forgets the cached id. */
  async function withDataSource<T>(run: (id: string) => Promise<T>): Promise<T> {
    try {
      return await run(await getDataSourceId());
    } catch (error) {
      if (error instanceof NotionApiError && error.status === 404) dataSourceId = null;
      throw error;
    }
  }

  /**
   * Resolves the real Notion property names (exact match first, then
   * case-insensitive) and `Label` options; throws NotesSchemaError with the
   * canonical names when a required property is missing or has another type.
   */
  async function fetchSchema(id: string): Promise<{ props: ResolvedProps; labels: NoteLabelDto[] }> {
    const dataSource = (await request('GET', `/data_sources/${encodeURIComponent(id)}`, config.token)) as DataSource;
    const properties = dataSource.properties ?? {};
    const entries = Object.entries(properties);
    const resolved: Partial<ResolvedProps> = {};
    const missing: string[] = [];

    for (const { key, canonical, type } of EXPECTED_PROPS) {
      if (properties[canonical]?.type === type) {
        resolved[key] = canonical;
        continue;
      }
      const match = entries.find(([name, prop]) => name.toLowerCase() === canonical.toLowerCase() && prop?.type === type);
      if (match) resolved[key] = match[0];
      else missing.push(canonical);
    }

    if (missing.length > 0) throw new NotesSchemaError(missing);
    const props = resolved as ResolvedProps;
    const labels = (properties[props.labels].multi_select?.options ?? []).map((option) => ({
      name: option.name,
      color: asColor(option.color),
    }));
    return { props, labels };
  }

  async function queryNotes(id: string, resolvedProps: ResolvedProps): Promise<NoteDto[]> {
    const pages: NotionPage[] = [];
    let cursor: string | null = null;
    for (let page = 0; page < MAX_QUERY_PAGES; page++) {
      const body: Record<string, unknown> = {
        sorts: [{ timestamp: 'last_edited_time', direction: 'descending' }],
        page_size: QUERY_PAGE_SIZE,
      };
      if (cursor) body.start_cursor = cursor;
      const response = (await request('POST', `/data_sources/${encodeURIComponent(id)}/query`, config.token, {
        body,
      })) as QueryResponse;
      for (const result of response.results) {
        if (result.object === 'page') pages.push(result as NotionPage);
      }
      if (!response.has_more || !response.next_cursor) break;
      cursor = response.next_cursor;
    }
    // Sequential: only long properties trigger extra requests, and Notion
    // allows ~3 requests per second
    const notes: NoteDto[] = [];
    for (const page of pages) notes.push(await toNoteDto(config.token, page, resolvedProps));
    return notes;
  }

  async function fetchBoard(): Promise<NotesBoardDto> {
    return withDataSource(async (id) => {
      const { props, labels } = await fetchSchema(id);
      return { labels, notes: await queryNotes(id, props) };
    });
  }

  /** Checks the schema and that every label exists in it: no label is created. */
  async function checkLabels(id: string, labels: string[] | undefined): Promise<ResolvedProps> {
    const { props, labels: schemaLabels } = await fetchSchema(id);
    const unknown = (labels ?? []).filter((name) => !schemaLabels.some((label) => label.name === name));
    if (unknown.length > 0) throw new NoteInputError(`Unknown labels: ${unknown.join(', ')}`);
    return props;
  }

  /** A new note is never archived. */
  async function createNote(input: NewNoteInput): Promise<NoteDto> {
    return withDataSource(async (id) => {
      const props = await checkLabels(id, input.labels);
      const page = (await request('POST', '/pages', config.token, {
        body: {
          parent: { type: 'data_source_id', data_source_id: id },
          properties: toProperties({ ...input, archived: false }, props),
        },
      })) as NotionPage;
      return toNoteDto(config.token, page, props);
    });
  }

  async function updateNote(pageId: string, changes: NoteChangesInput): Promise<NoteDto> {
    return withDataSource(async (id) => {
      const props = await checkLabels(id, changes.labels);
      const page = (await request('PATCH', `/pages/${encodeURIComponent(pageId)}`, config.token, {
        body: { properties: toProperties(changes, props) },
      })) as NotionPage;
      return toNoteDto(config.token, page, props);
    });
  }

  /** Moves the page to Notion's trash (recoverable from Notion). */
  async function trashNote(pageId: string): Promise<void> {
    await request('PATCH', `/pages/${encodeURIComponent(pageId)}`, config.token, { body: { in_trash: true } });
  }

  return { fetchBoard, createNote, updateNote, trashNote };
}

export type NotionNotesClient = ReturnType<typeof createNotionNotesClient>;
