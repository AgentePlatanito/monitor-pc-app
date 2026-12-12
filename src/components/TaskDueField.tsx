import { useEffect, useRef, useState } from 'react';
import { addDaysKey, dueDateLabel, todayKey } from '../services/taskDates';

interface TaskDueFieldProps {
  due: string | null; // 'YYYY-MM-DD'
  now: Date;
  disabled?: boolean;
  onChange: (due: string | null) => void;
}

// Due date of the task panels (edit and create): Today / Tomorrow / Pick date
// / Clear, with "Date" and the chosen date ("Mon, Nov 3" / "No date") as the
// label. "Pick date" stays active and shows the date when it is neither
// Today nor Tomorrow.
function TaskDueField({ due, now, disabled = false, onChange }: TaskDueFieldProps) {
  const [isPickingDate, setIsPickingDate] = useState(false);
  const dateInputRef = useRef<HTMLInputElement>(null);
  const today = todayKey(now);
  const tomorrow = addDaysKey(today, 1);
  const isPicked = due !== null && due !== today && due !== tomorrow;

  // The native picker opens on "Pick date"; browsers without showPicker()
  // still get the visible input
  useEffect(() => {
    if (!isPickingDate) return;
    const input = dateInputRef.current;
    input?.focus();
    try {
      input?.showPicker?.();
    } catch {
      // not allowed here: the visible input is enough
    }
  }, [isPickingDate]);

  return (
    <div className="task-edit-field">
      <div className="task-edit-label">
        <span>Date</span>
        <span className="task-edit-field-value">{due ? dueDateLabel(due, now) : 'No date'}</span>
      </div>
      <div className="task-edit-due-buttons">
        <button
          type="button"
          className={`task-edit-chip${due === today ? ' active' : ''}`}
          disabled={disabled}
          onClick={() => onChange(today)}
        >
          Today
        </button>
        <button
          type="button"
          className={`task-edit-chip${due === tomorrow ? ' active' : ''}`}
          disabled={disabled}
          onClick={() => onChange(tomorrow)}
        >
          Tomorrow
        </button>
        <button
          type="button"
          className={`task-edit-chip${isPicked ? ' active' : ''}`}
          disabled={disabled}
          onClick={() => setIsPickingDate(true)}
        >
          {isPicked ? dueDateLabel(due, now) : 'Pick date'}
        </button>
        <button
          type="button"
          className="task-edit-chip"
          onClick={() => onChange(null)}
          disabled={disabled || due === null}
        >
          Clear
        </button>
      </div>
      {isPickingDate && (
        <input
          ref={dateInputRef}
          type="date"
          className="task-edit-date-input"
          value={due ?? ''}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value || null)}
          aria-label="Due date"
        />
      )}
    </div>
  );
}

export default TaskDueField;
