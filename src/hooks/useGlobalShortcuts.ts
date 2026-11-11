import { useEffect, useEffectEvent } from 'react';
import {
  SHORTCUT_CYCLE_VIEWS,
  SHORTCUT_FULLSCREEN_CODE,
  SHORTCUT_LEGEND_CODE,
  SHORTCUT_NEW_NOTE_CODE,
  SHORTCUT_NEXT_CODE,
  SHORTCUT_POMODORO_CODE,
  SHORTCUT_PREVIOUS_CODE,
  SHORTCUT_SAVE_CODE,
} from '../constants/shortcuts';
import type { AppView } from '../App';

interface GlobalShortcutHandlers {
  cycleView: AppView; // where Alt+1 / Alt+2 count from: the view, or the one Keys was entered from
  onSelectView: (view: AppView) => void;
  onToggleShortcuts: () => void;
  onNewNote: () => void;
  onTogglePomodoro: () => void;
  canToggleFullscreen: boolean; // without the Fullscreen API, Alt+F and F11 stay the browser's
  onToggleFullscreen: () => void;
}

interface Shortcut {
  run: () => void;
  blockedByPanel: boolean;
}

// Circular, in dock order
function adjacentView(view: AppView, step: 1 | -1): AppView {
  const count = SHORTCUT_CYCLE_VIEWS.length;
  const index = SHORTCUT_CYCLE_VIEWS.indexOf(view);
  return SHORTCUT_CYCLE_VIEWS[(index + step + count) % count];
}

function navigationTarget(code: string, view: AppView): AppView | null {
  if (code === SHORTCUT_PREVIOUS_CODE) return adjacentView(view, -1);
  if (code === SHORTCUT_NEXT_CODE) return adjacentView(view, 1);
  return null;
}

// The exact combination only: AltGr reports as Ctrl+Alt, so typing `|` or `@` on
// a Spanish keyboard (AltGr+1 / AltGr+2) matches neither Ctrl nor Alt.
export function isCtrlOnly(event: KeyboardEvent): boolean {
  return event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
}

function isAltOnly(event: KeyboardEvent): boolean {
  return event.altKey && !event.ctrlKey && !event.shiftKey && !event.metaKey;
}

function hasNoModifiers(event: KeyboardEvent): boolean {
  return !event.ctrlKey && !event.altKey && !event.shiftKey && !event.metaKey;
}

// The note, create-task and edit-task panels all share this class, so their
// open state doesn't need to be lifted up to App.
function isPanelOpen(): boolean {
  return document.querySelector('.task-edit-panel') !== null;
}

export function useGlobalShortcuts({
  cycleView,
  onSelectView,
  onToggleShortcuts,
  onNewNote,
  onTogglePomodoro,
  canToggleFullscreen,
  onToggleFullscreen,
}: GlobalShortcutHandlers) {
  const findShortcut = (event: KeyboardEvent): Shortcut | null => {
    if (isCtrlOnly(event)) {
      // Only captured here, so the browser's "Save page" never opens: an open
      // note panel listens for it itself (NoteEditPanel).
      if (event.code === SHORTCUT_SAVE_CODE) return { run: () => {}, blockedByPanel: false };
      return null;
    }
    if (isAltOnly(event)) {
      const target = navigationTarget(event.code, cycleView);
      // Changing view would unmount an open panel and lose its draft
      if (target) return { run: () => onSelectView(target), blockedByPanel: true };
      if (event.code === SHORTCUT_LEGEND_CODE) return { run: onToggleShortcuts, blockedByPanel: true };
      if (event.code === SHORTCUT_NEW_NOTE_CODE) return { run: onNewNote, blockedByPanel: true };
      if (event.code === SHORTCUT_POMODORO_CODE) return { run: onTogglePomodoro, blockedByPanel: false };
      if (event.code === SHORTCUT_FULLSCREEN_CODE && canToggleFullscreen) {
        return { run: onToggleFullscreen, blockedByPanel: false };
      }
      return null;
    }
    if (hasNoModifiers(event) && event.code === 'F11' && canToggleFullscreen) {
      return { run: onToggleFullscreen, blockedByPanel: false };
    }
    return null;
  };

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    const shortcut = findShortcut(event);
    if (shortcut === null) return;

    // Key repeats stay captured too: otherwise holding the keys would reach the
    // browser (Alt+F opens Chrome's menu) after the first press.
    event.preventDefault();
    if (event.repeat) return;
    if (shortcut.blockedByPanel && isPanelOpen()) return;

    shortcut.run();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);
}
