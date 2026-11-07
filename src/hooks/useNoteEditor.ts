import { useState } from 'react';
import { useEditor, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TaskItem, TaskList } from '@tiptap/extension-list';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import { Fragment, Slice } from '@tiptap/pm/model';
import type { EditorView } from '@tiptap/pm/view';
import type { marked } from 'marked';
import { createNoteMarked } from '../services/noteMarkdown';

// Pasting is always plain text, one paragraph per line, and symbols stay as
// text. `true` also with no text: nothing else from the clipboard goes in.
function pastePlainText(view: EditorView, event: ClipboardEvent): boolean {
  const text = event.clipboardData?.getData('text/plain').replace(/\r?\n$/, '');
  if (!text) return true;

  const { schema, selection, tr } = view.state;
  if (selection.$from.parent.type.spec.code) {
    view.dispatch(tr.insertText(text).scrollIntoView());
    return true;
  }
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => schema.nodes.paragraph.create(null, line ? schema.text(line) : null));
  // Open at both ends: the first and last lines join the block at the cursor
  view.dispatch(tr.replaceSelection(new Slice(Fragment.from(paragraphs), 1, 1)).scrollIntoView());
  return true;
}

function createExtensions() {
  return [
    // Link stays registered with no button so a Markdown URL survives a save
    StarterKit.configure({ link: { openOnClick: false, autolink: false, linkOnPaste: false } }),
    TaskList,
    TaskItem.configure({ nested: true }),
    Placeholder.configure({ placeholder: 'Note' }),
    // Typed as the global `marked`, but it only uses what a Marked instance has too
    Markdown.configure({ marked: createNoteMarked() as unknown as typeof marked }),
  ];
}

// Without the final line breaks: on the first transaction (a mere click)
// StarterKit's TrailingNode adds an empty paragraph after a final list, quote or
// code block, and that isn't a change to save
function readMarkdown(editor: Editor): string {
  return editor.getMarkdown().replace(/\n+$/, '');
}

interface NoteEditor {
  editor: Editor;
  baseline: string; // what the editor generates for the content it opened with
  getContent: () => string; // the content to compare with baseline and to save
}

/**
 * The note's rich text editor (spec 20). Content goes in and out as Markdown.
 * Changes are measured against `baseline`, not the raw content: opening a note
 * whose Markdown normalizes differently must not rewrite it.
 */
export function useNoteEditor(content: string): NoteEditor {
  // One marked per editor: opening notes doesn't pile up tokenizers on it
  const [extensions] = useState(createExtensions);
  const editor = useEditor({
    extensions,
    content,
    contentType: 'markdown',
    editorProps: {
      attributes: { 'aria-label': 'Note', 'aria-multiline': 'true' },
      handlePaste: pastePlainText,
    },
  });
  const [baseline] = useState(() => readMarkdown(editor));

  return { editor, baseline, getContent: () => readMarkdown(editor) };
}
