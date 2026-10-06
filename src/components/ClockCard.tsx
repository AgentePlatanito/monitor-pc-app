import { useEffect, useState } from 'react';
import { Clock } from '@phosphor-icons/react';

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

interface ClockCardProps {
  onPomodoroClick: () => void;
}

function ClockCard({ onPomodoroClick }: ClockCardProps) {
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
      <div className="clock-content">
        <div className="clock-time">{formatTime(now)}</div>
        <div className="clock-date">{now.toLocaleDateString('en-US', DATE_FORMAT)}</div>
        <button type="button" className="pomodoro-btn" onClick={onPomodoroClick}>
          🍅 Pomodoro Timer
        </button>
      </div>
    </div>
  );
}

export default ClockCard;
