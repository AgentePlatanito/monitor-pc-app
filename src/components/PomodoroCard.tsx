import { ArrowCounterClockwise, ArrowLeft, Play, SkipForward } from '@phosphor-icons/react';

interface PomodoroCardProps {
  onBack: () => void;
}

// Static Idle-state mockup; the timer logic belongs to its own spec.
function PomodoroCard({ onBack }: PomodoroCardProps) {
  return (
    <div className="card module-pomodoro">
      <div className="orb-container theme-idle">
        <div className="orb orb-1" />
        <div className="orb orb-2" />
        <div className="orb orb-3" />
      </div>

      <div className="pomodoro-content">
        <div className="pomodoro-header">
          <button type="button" className="back-btn" onClick={onBack}>
            <ArrowLeft />
            System Dashboard
          </button>
          <div className="phase-badge badge-idle">Standby</div>
        </div>

        <div className="pomodoro-center">
          <div className="rep-display">REP 1 / 4</div>
          <div className="time-display">20:00</div>
          <div className="phase-text">Ready to start</div>
        </div>

        <div className="pomodoro-controls">
          <button type="button" className="glass-btn btn-small" title="Reset">
            <ArrowCounterClockwise />
          </button>
          <button type="button" className="glass-btn btn-large" title="Play/Pause">
            <Play weight="fill" />
          </button>
          <button type="button" className="glass-btn btn-small disabled" title="Skip Phase" disabled>
            <SkipForward />
          </button>
        </div>

        <div className="pomodoro-settings">
          <div className="setting-group">
            <label className="setting-label" htmlFor="pomodoro-focus">Focus (min)</label>
            <input id="pomodoro-focus" type="number" defaultValue={20} min={1} max={120} className="glass-input" />
          </div>
          <div className="setting-group">
            <label className="setting-label" htmlFor="pomodoro-rest">Rest (min)</label>
            <input id="pomodoro-rest" type="number" defaultValue={5} min={1} max={60} className="glass-input" />
          </div>
          <div className="setting-group">
            <label className="setting-label" htmlFor="pomodoro-reps">Reps</label>
            <input id="pomodoro-reps" type="number" defaultValue={4} min={1} max={20} className="glass-input" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default PomodoroCard;
