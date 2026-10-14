import { useEffect, useState } from 'react';
import { Clock } from '@phosphor-icons/react';
import { formatTime as formatPomodoroTime } from '../hooks/usePomodoroTimer';
import type { PomodoroState } from '../types/pomodoro';

const TICK_INTERVAL_MS = 1000;

const DATE_FORMAT: Intl.DateTimeFormatOptions = {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
};

function formatTime(date: Date): string {
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

function pomodoroButtonLabel({ phase, isRunning, timeRemainingSeconds }: PomodoroState): string {
  if (phase !== 'focus' && phase !== 'rest') return '🍅 Pomodoro Timer';
  const time = formatPomodoroTime(timeRemainingSeconds);
  if (!isRunning) return `🍅 Paused ${time}`;
  return `🍅 ${phase === 'focus' ? 'Focus' : 'Rest'} ${time}`;
}

interface ClockCardProps {
  onPomodoroClick: () => void;
  pomodoro: PomodoroState; // drives the button's indicator
}

function ClockCard({ onPomodoroClick, pomodoro }: ClockCardProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const intervalId = setInterval(() => setNow(new Date()), TICK_INTERVAL_MS);
    return () => clearInterval(intervalId);
  }, []);

  return (
    <div className="card module-clock">
      <div className="header">
        <Clock />
        Date & Time
      </div>
      <div className="clock-wrapper">
        <div className="clock-left">
          <div className="clock-time">{formatTime(now)}</div>
        </div>
        <div className="clock-right">
          <div className="clock-date">{now.toLocaleDateString('en-US', DATE_FORMAT)}</div>
          <button type="button" className="pomodoro-btn" onClick={onPomodoroClick}>
            {pomodoroButtonLabel(pomodoro)}
          </button>
        </div>
      </div>
    </div>
  );
}

export default ClockCard;
