import type { AppView } from '../App';

// The views Alt+1 / Alt+2 walk through, circular, in the same order as the
// dock's DOCK_ITEMS (spec 22). Keys is not in the cycle: only Alt+K opens it.
export const SHORTCUT_CYCLE_VIEWS: AppView[] = ['home', 'tasks', 'notes', 'system', 'pomodoro', 'camera'];

export const SHORTCUT_PREVIOUS_CODE = 'Digit1'; // with Alt
export const SHORTCUT_NEXT_CODE = 'Digit2'; // with Alt
export const SHORTCUT_LEGEND_CODE = 'KeyK'; // with Alt
export const SHORTCUT_NEW_NOTE_CODE = 'KeyA'; // with Alt
export const SHORTCUT_POMODORO_CODE = 'KeyS'; // with Alt
export const SHORTCUT_FULLSCREEN_CODE = 'KeyF'; // with Alt; F11 with no modifiers too
export const SHORTCUT_SAVE_CODE = 'KeyS'; // with Ctrl

// The legend of the Keys view. Each string in `keys` is one <kbd>; several are
// alternatives.
export const SHORTCUT_GROUPS: { title: string; items: { keys: string[]; action: string }[] }[] = [
  {
    title: 'Navigation',
    items: [
      { keys: ['Alt+1'], action: 'Previous view' },
      { keys: ['Alt+2'], action: 'Next view' },
      { keys: ['Alt+K'], action: 'Show or hide this legend' },
    ],
  },
  {
    title: 'General',
    items: [
      { keys: ['Alt+S'], action: 'Start or pause Pomodoro' },
      { keys: ['Alt+F', 'F11'], action: 'Toggle full screen' },
      { keys: ['Esc'], action: 'Close the open panel or popover' },
    ],
  },
  {
    title: 'Notes',
    items: [
      { keys: ['Alt+A'], action: 'New note' },
      { keys: ['Ctrl+S'], action: 'Save and close' },
    ],
  },
  {
    title: 'Note editor',
    items: [
      { keys: ['Ctrl+B'], action: 'Bold' },
      { keys: ['Ctrl+I'], action: 'Italic' },
      { keys: ['Ctrl+U'], action: 'Underline' },
      { keys: ['Ctrl+Z'], action: 'Undo' },
      { keys: ['Tab', 'Shift+Tab'], action: 'List level' },
    ],
  },
  {
    title: 'Tasks',
    items: [
      { keys: ['Ctrl+S'], action: 'Save or create task' },
      { keys: ['Enter'], action: 'Create task, in the new task title' },
      { keys: ['Enter'], action: 'Add subtask, in the subtask field' },
    ],
  },
  {
    title: 'Camera (when live)',
    items: [
      { keys: ['↑', '↓', '←', '→'], action: 'Move' },
      { keys: ['H'], action: 'Center' },
      { keys: ['+', '-'], action: 'Zoom' },
    ],
  },
];
