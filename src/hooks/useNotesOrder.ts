import { useCallback, useEffect, useState } from 'react';
import { loadNotesOrders, pruneNotesOrders, saveNotesOrders, type NotesOrders } from '../services/notesOrder';

export interface NotesOrderState {
  orders: NotesOrders;
  setTabOrder: (tabKey: string, ids: string[]) => void;
  /** Forgets removed labels and deleted notes. Call only with a loaded board. */
  prune: (labels: string[], noteIds: Set<string>) => void;
}

// Drag & drop order of the Notes card, one per filter tab, mirrored into
// localStorage (services/notesOrder.ts).
export function useNotesOrder(): NotesOrderState {
  const [orders, setOrders] = useState<NotesOrders>(loadNotesOrders);

  useEffect(() => {
    saveNotesOrders(orders);
  }, [orders]);

  const setTabOrder = useCallback((tabKey: string, ids: string[]) => {
    setOrders((current) => ({ ...current, [tabKey]: ids }));
  }, []);

  // Same object back when nothing is stale, so React skips the render
  const prune = useCallback((labels: string[], noteIds: Set<string>) => {
    setOrders((current) => pruneNotesOrders(current, labels, noteIds));
  }, []);

  return { orders, setTabOrder, prune };
}
