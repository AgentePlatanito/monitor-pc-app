import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import type { LauncherFolderDto } from '../types/launcher';

// Folder of the app dock (spec 19): one .app-btn that opens a glass panel
// (.app-folder-panel) with its programs above it, at most 6 per row. AppDock
// keeps which folder is open, so only one is at a time, and closes it on a
// launch from the panel and on a mode change. The folder itself closes it on a
// second click, Esc (focus back to the folder) and a pointer down outside the
// folder and its panel (the rest of the dock included). From the LAN the folder still opens; only its programs are disabled.

const PANEL_MAX_COLUMNS = 6;

interface AppFolderProps {
  folder: LauncherFolderDto;
  icon: ReactNode;
  isOpen: boolean;
  isRunning: boolean; // one of its programs is open
  onToggle: () => void;
  onClose: () => void;
  /** The panel's .app-btn programs, rendered by AppDock. */
  children: ReactNode;
}

export default function AppFolder({ folder, icon, isOpen, isRunning, onToggle, onClose, children }: AppFolderProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!isOpen) return;

    // Opening takes the focus to the first program (a disabled one, from the
    // LAN, cannot take it: it stays on the folder).
    panelRef.current?.querySelector<HTMLButtonElement>('.app-btn:not(:disabled)')?.focus();

    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape') return;
      onCloseRef.current();
      buttonRef.current?.focus();
    };
    // The folder's own button is left to its onClick (a second click closes);
    // its panel keeps it open, so a click on a program reaches the launch.
    const onPointerDown = (pointerEvent: PointerEvent) => {
      if (wrapRef.current?.contains(pointerEvent.target as Node)) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [isOpen]);

  const style = {
    '--folder-color': folder.color ?? 'var(--text-main)',
    '--folder-columns': Math.min(folder.apps.length, PANEL_MAX_COLUMNS),
  } as CSSProperties;

  return (
    <div ref={wrapRef} className="app-folder-wrap" style={style}>
      <button
        ref={buttonRef}
        type="button"
        className={`app-btn app-folder${isOpen ? ' is-open' : ''}${isRunning ? ' is-running' : ''}`}
        // The dot's color; not on the wrapper, or the panel's programs would inherit it
        style={{ '--app-color': folder.color ?? 'var(--text-main)' } as CSSProperties}
        data-tooltip={folder.name}
        aria-label={folder.name}
        aria-haspopup="true"
        aria-expanded={isOpen}
        onClick={onToggle}
      >
        {icon}
      </button>

      {isOpen && (
        <div ref={panelRef} className="app-folder-panel" role="group" aria-label={folder.name}>
          {children}
        </div>
      )}
    </div>
  );
}
