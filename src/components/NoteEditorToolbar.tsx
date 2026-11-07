import { useEditorState, type Editor } from '@tiptap/react';
import {
  CodeBlock,
  Eraser,
  ListBullets,
  ListChecks,
  ListNumbers,
  Quotes,
  TextB,
  TextHOne,
  TextHTwo,
  TextItalic,
  TextStrikethrough,
  TextUnderline,
  type Icon,
} from '@phosphor-icons/react';

interface ToolbarButton {
  id: string;
  label: string; // aria-label and title
  icon: Icon;
  run: (editor: Editor) => void;
  isActive?: (editor: Editor) => boolean; // none = an action, not a format
}

const TOOLBAR_GROUPS: { label: string; buttons: ToolbarButton[] }[] = [
  {
    label: 'Text',
    buttons: [
      {
        id: 'bold',
        label: 'Bold (Ctrl+B)',
        icon: TextB,
        run: (editor) => editor.chain().focus().toggleBold().run(),
        isActive: (editor) => editor.isActive('bold'),
      },
      {
        id: 'italic',
        label: 'Italic (Ctrl+I)',
        icon: TextItalic,
        run: (editor) => editor.chain().focus().toggleItalic().run(),
        isActive: (editor) => editor.isActive('italic'),
      },
      {
        id: 'underline',
        label: 'Underline (Ctrl+U)',
        icon: TextUnderline,
        run: (editor) => editor.chain().focus().toggleUnderline().run(),
        isActive: (editor) => editor.isActive('underline'),
      },
      {
        id: 'strike',
        label: 'Strikethrough (Ctrl+Shift+S)',
        icon: TextStrikethrough,
        run: (editor) => editor.chain().focus().toggleStrike().run(),
        isActive: (editor) => editor.isActive('strike'),
      },
      {
        id: 'clear',
        label: 'Clear formatting',
        icon: Eraser,
        run: (editor) => editor.chain().focus().unsetAllMarks().clearNodes().run(),
      },
    ],
  },
  {
    label: 'Blocks',
    buttons: [
      {
        id: 'heading-1',
        label: 'Heading 1 (Ctrl+Alt+1)',
        icon: TextHOne,
        run: (editor) => editor.chain().focus().toggleHeading({ level: 1 }).run(),
        isActive: (editor) => editor.isActive('heading', { level: 1 }),
      },
      {
        id: 'heading-2',
        label: 'Heading 2 (Ctrl+Alt+2)',
        icon: TextHTwo,
        run: (editor) => editor.chain().focus().toggleHeading({ level: 2 }).run(),
        isActive: (editor) => editor.isActive('heading', { level: 2 }),
      },
      {
        id: 'quote',
        label: 'Quote (Ctrl+Shift+B)',
        icon: Quotes,
        run: (editor) => editor.chain().focus().toggleBlockquote().run(),
        isActive: (editor) => editor.isActive('blockquote'),
      },
      {
        id: 'code-block',
        label: 'Code block (Ctrl+Alt+C)',
        icon: CodeBlock,
        run: (editor) => editor.chain().focus().toggleCodeBlock().run(),
        isActive: (editor) => editor.isActive('codeBlock'),
      },
    ],
  },
  {
    label: 'Lists',
    buttons: [
      {
        id: 'ordered-list',
        label: 'Numbered list (Ctrl+Shift+7)',
        icon: ListNumbers,
        run: (editor) => editor.chain().focus().toggleOrderedList().run(),
        isActive: (editor) => editor.isActive('orderedList'),
      },
      {
        id: 'bullet-list',
        label: 'Bulleted list (Ctrl+Shift+8)',
        icon: ListBullets,
        run: (editor) => editor.chain().focus().toggleBulletList().run(),
        isActive: (editor) => editor.isActive('bulletList'),
      },
      {
        id: 'task-list',
        label: 'Checklist (Ctrl+Shift+9)',
        icon: ListChecks,
        run: (editor) => editor.chain().focus().toggleTaskList().run(),
        isActive: (editor) => editor.isActive('taskList'),
      },
    ],
  },
];

const TOOLBAR_BUTTONS = TOOLBAR_GROUPS.flatMap((group) => group.buttons);

interface NoteEditorToolbarProps {
  editor: Editor;
  disabled: boolean;
}

// Formatting bar of the note editor (spec 20)
function NoteEditorToolbar({ editor, disabled }: NoteEditorToolbarProps) {
  // Which formats are active at the cursor; re-renders only when one changes
  const active = useEditorState({
    editor,
    selector: ({ editor: current }) =>
      Object.fromEntries(TOOLBAR_BUTTONS.map(({ id, isActive }) => [id, isActive?.(current) ?? false])),
  });

  return (
    <div className="note-editor-toolbar" role="toolbar" aria-label="Formatting">
      {TOOLBAR_GROUPS.map((group) => (
        <div key={group.label} className="note-editor-group" role="group" aria-label={group.label}>
          {group.buttons.map(({ id, label, icon: ButtonIcon, run, isActive }) => (
            <button
              key={id}
              type="button"
              className={`note-editor-btn${active[id] ? ' is-active' : ''}`}
              // Keeps the focus and the selection in the editor
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => run(editor)}
              disabled={disabled}
              aria-label={label}
              aria-pressed={isActive ? active[id] : undefined}
              title={label}
            >
              <ButtonIcon />
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

export default NoteEditorToolbar;
