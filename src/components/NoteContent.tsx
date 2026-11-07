import { createElement, useMemo, type ReactNode } from 'react';
import { CheckSquare, Square } from '@phosphor-icons/react';
import type { Token, Tokens } from 'marked';
import { decodeNoteEntities, isEmptyNoteParagraph, parseNoteMarkdown } from '../services/noteMarkdown';

function renderInline(tokens: Token[]): ReactNode[] {
  const nodes: ReactNode[] = [];
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    switch (token.type) {
      case 'html': {
        // The parser only lets <u> and </u> through. They are separate tokens
        // around what they underline; one with no pair has no effect.
        const closing = tokens.findIndex(
          (other, otherIndex) => otherIndex > index && other.type === 'html' && /^<\/u>/i.test(other.raw),
        );
        if (/^<u>/i.test(token.raw) && closing !== -1) {
          nodes.push(<u key={index}>{renderInline(tokens.slice(index + 1, closing))}</u>);
          index = closing;
        }
        break;
      }
      case 'text': {
        const { text, tokens: children } = token as Tokens.Text;
        nodes.push(children ? renderInline(children) : decodeNoteEntities(text));
        break;
      }
      case 'escape':
        nodes.push((token as Tokens.Escape).text);
        break;
      case 'strong':
        nodes.push(<strong key={index}>{renderInline((token as Tokens.Strong).tokens)}</strong>);
        break;
      case 'em':
        nodes.push(<em key={index}>{renderInline((token as Tokens.Em).tokens)}</em>);
        break;
      case 'del':
        nodes.push(<s key={index}>{renderInline((token as Tokens.Del).tokens)}</s>);
        break;
      case 'codespan':
        nodes.push(<code key={index}>{(token as Tokens.Codespan).text}</code>);
        break;
      case 'br':
        nodes.push(<br key={index} />);
        break;
      case 'link': // as text: the whole note is the click target
        nodes.push(renderInline((token as Tokens.Link).tokens));
        break;
      case 'image':
        nodes.push(decodeNoteEntities((token as Tokens.Image).text));
        break;
      default:
        nodes.push(token.raw);
    }
  }
  return nodes;
}

// Items with and without a checkbox go in separate lists, like in the editor
function splitByTask(items: Tokens.ListItem[]): Tokens.ListItem[][] {
  const runs: Tokens.ListItem[][] = [];
  for (const item of items) {
    const last = runs[runs.length - 1];
    if (last && Boolean(last[0].task) === Boolean(item.task)) last.push(item);
    else runs.push([item]);
  }
  return runs;
}

function renderList(list: Tokens.List, key: number): ReactNode {
  if (list.ordered) {
    return (
      <ol key={key} start={list.start === '' ? undefined : list.start}>
        {list.items.map((item, index) => (
          <li key={index}>{renderBlocks(item.tokens)}</li>
        ))}
      </ol>
    );
  }
  return splitByTask(list.items).map((run, runIndex) =>
    run[0].task ? (
      <ul key={`${key}-${runIndex}`} data-type="taskList">
        {run.map((item, index) => (
          <li key={index} data-checked={Boolean(item.checked)}>
            {item.checked ? <CheckSquare weight="fill" aria-label="Done" /> : <Square aria-label="To do" />}
            <div>{renderBlocks(item.tokens)}</div>
          </li>
        ))}
      </ul>
    ) : (
      <ul key={`${key}-${runIndex}`}>
        {run.map((item, index) => (
          <li key={index}>{renderBlocks(item.tokens)}</li>
        ))}
      </ul>
    ),
  );
}

function renderBlocks(tokens: Token[]): ReactNode[] {
  return tokens.map((token, index) => {
    switch (token.type) {
      case 'paragraph': {
        const { tokens: children } = token as Tokens.Paragraph;
        return <p key={index}>{isEmptyNoteParagraph(children) ? <br /> : renderInline(children)}</p>;
      }
      case 'heading': {
        const { depth, tokens: children } = token as Tokens.Heading;
        return createElement(`h${depth}`, { key: index }, renderInline(children));
      }
      case 'text': // an item of a tight list
        return renderInline([token]);
      case 'list':
        return renderList(token as Tokens.List, index);
      case 'blockquote':
        return <blockquote key={index}>{renderBlocks((token as Tokens.Blockquote).tokens)}</blockquote>;
      case 'code':
        return (
          <pre key={index}>
            <code>{(token as Tokens.Code).text}</code>
          </pre>
        );
      case 'hr':
        return <hr key={index} />;
      case 'checkbox': // its item draws it
        return null;
      case 'space': {
        // The editor reads every 2 line breaks past the first 2 as an empty paragraph
        const breaks = token.raw.split('\n').length - 1;
        const empty = Math.max(Math.floor(breaks / 2) - 1, 0);
        return Array.from({ length: empty }, (_, emptyIndex) => (
          <p key={`${index}-${emptyIndex}`}>
            <br />
          </p>
        ));
      }
      default: // tables and the like: what was written, as text
        return <p key={index}>{token.raw.trimEnd()}</p>;
    }
  });
}

interface NoteContentProps {
  content: string; // Markdown
}

// A note's content in the mosaic (spec 20): read only, built with React elements
// from marked's tokens, so nothing in a note can reach the page as HTML.
function NoteContent({ content }: NoteContentProps) {
  const blocks = useMemo(() => renderBlocks(parseNoteMarkdown(content)), [content]);
  return <div className="note-content">{blocks}</div>;
}

export default NoteContent;
