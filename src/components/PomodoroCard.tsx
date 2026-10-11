import { useState, type KeyboardEvent } from 'react';
import { ArrowCounterClockwise, ArrowLeft, Pause, Play, SkipForward } from '@phosphor-icons/react';
import { DEFAULT_POMODORO_SETTINGS, POMODORO_SETTING_LIMITS } from '../constants/pomodoro';
import { formatTime } from '../hooks/usePomodoroTimer';
import type { PomodoroPhase, PomodoroSettings, PomodoroState } from '../types/pomodoro';

interface PomodoroCardProps {
  settings: PomodoroSettings;
  state: PomodoroState;
  notificationsAvailable: boolean; // false if denied or unsupported
  onPlayPause: () => void;
  onReset: () => void;
  onSkip: () => void;
  onUpdateSettings: (partial: Partial<PomodoroSettings>) => void;
  onBack: () => void;
}

const PHASE_CONTENT: Record<PomodoroPhase, { theme: string; badgeClass: string; badgeLabel: string; text: string }> = {
  idle: { theme: 'theme-idle', badgeClass: 'badge-idle', badgeLabel: 'Standby', text: 'Ready to start' },
  focus: { theme: 'theme-focus', badgeClass: 'badge-focus', badgeLabel: 'Focus', text: 'Focus time' },
  rest: { theme: 'theme-rest', badgeClass: 'badge-rest', badgeLabel: 'Rest', text: 'Take a breather' },
  done: { theme: 'theme-idle', badgeClass: 'badge-idle', badgeLabel: 'Done', text: 'Session Complete!' },
};

const SETTING_FIELDS: { key: keyof PomodoroSettings; id: string; label: string }[] = [
  { key: 'focusMinutes', id: 'pomodoro-focus', label: 'Focus (min)' },
  { key: 'restMinutes', id: 'pomodoro-rest', label: 'Rest (min)' },
  { key: 'totalReps', id: 'pomodoro-reps', label: 'Reps' },
];

// Empty or non-numeric falls back to the default; anything else is clamped.
function parseSetting(key: keyof PomodoroSettings, raw: string): number {
  const parsed = Number(raw.trim());
  if (raw.trim() === '' || !Number.isFinite(parsed)) return DEFAULT_POMODORO_SETTINGS[key];
  const { min, max } = POMODORO_SETTING_LIMITS[key];
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

interface SettingInputProps {
  settingKey: keyof PomodoroSettings;
  id: string;
  value: number;
  disabled: boolean;
  onCommit: (value: number) => void;
}

// Keeps the typed text locally so the field can be cleared while editing;
// the value is only committed on blur or Enter, like the mockup's `change`.
function SettingInput({ settingKey, id, value, disabled, onCommit }: SettingInputProps) {
  const [draft, setDraft] = useState(String(value));
  const { min, max } = POMODORO_SETTING_LIMITS[settingKey];

  const commit = () => {
    const next = parseSetting(settingKey, draft);
    setDraft(String(next));
    if (next !== value) onCommit(next);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') event.currentTarget.blur();
  };

  return (
    <input
      id={id}
      type="number"
      value={draft}
      min={min}
      max={max}
      disabled={disabled}
      className="glass-input"
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={handleKeyDown}
    />
  );
}

function PomodoroCard({
  settings,
  state,
  notificationsAvailable,
  onPlayPause,
  onReset,
  onSkip,
  onUpdateSettings,
  onBack,
}: PomodoroCardProps) {
  const content = PHASE_CONTENT[state.phase];
  const settingsLocked = state.phase !== 'idle';
  const skipDisabled = state.phase === 'idle' || state.phase === 'done';

  return (
    <div className="card module-pomodoro">
      <div className={`orb-container ${content.theme}`}>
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
          <div className={`phase-badge ${content.badgeClass}`}>{content.badgeLabel}</div>
        </div>

        <div className="pomodoro-center">
          <div className="rep-display">
            REP {state.currentRep} / {settings.totalReps}
          </div>
          <div className="time-display">{formatTime(state.timeRemainingSeconds)}</div>
          <div className="phase-text">{content.text}</div>
        </div>

        <div className="pomodoro-controls">
          <button type="button" className="glass-btn btn-small" title="Reset" onClick={onReset}>
            <ArrowCounterClockwise />
          </button>
          <button type="button" className="glass-btn btn-large" title="Play/Pause" onClick={onPlayPause}>
            {state.isRunning ? <Pause weight="fill" /> : <Play weight="fill" />}
          </button>
          <button
            type="button"
            className={`glass-btn btn-small${skipDisabled ? ' disabled' : ''}`}
            title="Skip Phase"
            disabled={skipDisabled}
            onClick={onSkip}
          >
            <SkipForward />
          </button>
        </div>

        <div className={`pomodoro-settings${settingsLocked ? ' is-disabled' : ''}`}>
          {SETTING_FIELDS.map(({ key, id, label }) => (
            <div key={key} className="setting-group">
              <label className="setting-label" htmlFor={id}>
                {label}
              </label>
              {/* Keyed by value so an external change (restore, clamp) resyncs the draft */}
              <SettingInput
                key={settings[key]}
                settingKey={key}
                id={id}
                value={settings[key]}
                disabled={settingsLocked}
                onCommit={(value) => onUpdateSettings({ [key]: value })}
              />
            </div>
          ))}
        </div>

        {!notificationsAvailable && <p className="pomodoro-notice">Desktop notifications are unavailable.</p>}
      </div>
    </div>
  );
}

export default PomodoroCard;
