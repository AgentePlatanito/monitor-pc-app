import { useEffect, useRef, type RefObject } from 'react';

/** Calls onClose on Esc or on a pointer down outside the panel. */
export function usePanelDismiss(panelRef: RefObject<HTMLElement | null>, onClose: () => void): void {
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') onCloseRef.current();
    };
    const onPointerDown = (pointerEvent: PointerEvent) => {
      if (panelRef.current?.contains(pointerEvent.target as Node)) return;
      onCloseRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    };
  }, [panelRef]);
}
