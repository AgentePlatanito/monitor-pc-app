import { useEffect } from 'react';
import { EditorContent, type Editor } from '@tiptap/react';
import NoteEditorToolbar from './NoteEditorToolbar';

interface NoteEditorProps {
  editor: Editor;
  disabled: boolean; // while the panel is saving
}

// Bar + writing area, as direct children of the panel: its flex column is what
// makes the writing area give up height first
function NoteEditor({ editor, disabled }: NoteEditorProps) {
  useEffect(() => {
    editor.setEditable(!disabled, false);
  }, [editor, disabled]);

  return (
    <>
      <NoteEditorToolbar editor={editor} disabled={disabled} />
      <EditorContent editor={editor} className="note-editor-body" />
    </>
  );
}

export default NoteEditor;
