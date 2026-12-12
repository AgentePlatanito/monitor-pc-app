import { useEffect, useRef, type RefObject } from 'react';

// The note, create-task and edit-task panels all share this class, so their
// open state doesn't need to be lifted up to App.
export function isPanelOpen(): boolean {
  return document.querySelector('.task-edit-panel') !== null;
}

/** Calls onClose on Esc or on a pointer down outside the panel (excluding .dock). */
export function usePanelDismiss(
  panelRef: RefObject<HTMLElement | null>,
  onClose: () => void,
  enabled = true,
): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') onCloseRef.current();
    };
    const onPointerDown = (pointerEvent: PointerEvent) => {
      const target = pointerEvent.target as Node | null;
      if (target && panelRef.current?.contains(target)) return;
      const element = target instanceof Element ? target : target?.parentElement;
      if (element?.closest('.dock')) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [panelRef, enabled]);
}
