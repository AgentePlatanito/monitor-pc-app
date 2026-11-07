import { Marked, type Token, type Tokens } from 'marked';

/**
 * The parser for a note's Markdown (spec 20). In `content` only <u> is HTML:
 * any other tag is text, so an old note saying "use <div> here" doesn't lose
 * it on save. An instance of its own because @tiptap/markdown registers its
 * tokenizers on the marked it gets, once per editor.
 */
export function createNoteMarked(): Marked {
  return new Marked({
    gfm: true,
    breaks: true,
    tokenizer: {
      // No token: the line goes on to be a paragraph
      html: () => undefined,
      // false: marked's own tokenizer; no token: the text tokenizer takes it
      tag: (src) => (/^<\/?u>/i.test(src) ? false : undefined),
    },
  });
}

const noteMarked = createNoteMarked();

export function parseNoteMarkdown(markdown: string): Token[] {
  return noteMarked.lexer(markdown);
}

const NAMED_ENTITIES: Record<string, string> = { lt: '<', gt: '>', quot: '"', amp: '&' };

function codePointToText(codePoint: number, entity: string): string {
  return codePoint > 0 && codePoint <= 0x10ffff ? String.fromCodePoint(codePoint) : entity;
}

/**
 * A text token's text as the reader sees it: marked leaves the entities the
 * editor writes (`AT&amp;T`) undecoded. The same ones the editor reads, so
 * `&copy;` stays as text in both.
 */
export function decodeNoteEntities(text: string): string {
  return text.replace(/&(?:#(\d{1,7})|#[xX]([0-9a-fA-F]{1,6})|(lt|gt|quot|amp));/g, (entity, dec, hex, name) => {
    if (dec !== undefined) return codePointToText(Number(dec), entity);
    if (hex !== undefined) return codePointToText(parseInt(hex, 16), entity);
    return NAMED_ENTITIES[name];
  });
}

/** How the editor saves consecutive empty paragraphs. */
export function isEmptyNoteParagraph(tokens: Token[]): boolean {
  if (tokens.length !== 1 || tokens[0].type !== 'text') return false;
  const { text } = tokens[0] as { text: string };
  return text === '&nbsp;' || text === ' ';
}

function tokenToPlainText(token: Token): string {
  switch (token.type) {
    case 'space':
    case 'hr':
    case 'checkbox':
    case 'html': // only <u> and </u> get here
      return '';
    case 'br':
      return '\n';
    case 'escape':
    case 'codespan':
    case 'code':
      return (token as Tokens.Generic).text;
    case 'image':
      return decodeNoteEntities((token as Tokens.Image).text);
    case 'list':
      return (token as Tokens.List).items.map(tokenToPlainText).join('\n');
    case 'list_item':
    case 'blockquote':
      return (token as Tokens.Generic).tokens!.map(tokenToPlainText).join('\n');
    case 'paragraph': {
      const { tokens } = token as Tokens.Paragraph;
      return isEmptyNoteParagraph(tokens) ? '' : tokens.map(tokenToPlainText).join('');
    }
    case 'text': {
      const { text, tokens } = token as Tokens.Text;
      return tokens ? tokens.map(tokenToPlainText).join('') : decodeNoteEntities(text);
    }
    default: {
      const { raw, tokens } = token as Tokens.Generic;
      return tokens ? tokens.map(tokenToPlainText).join('') : raw.trimEnd();
    }
  }
}

/** A note's text without symbols, to search in: `*pan*` → `pan`. */
export function markdownToPlainText(markdown: string): string {
  return parseNoteMarkdown(markdown).map(tokenToPlainText).join('\n');
}
