import { ArrowClockwise, ClockClockwise } from '@phosphor-icons/react';
import { REFRESH_RATE_OPTIONS } from '../constants/refreshRate';

interface RefreshRateControlProps {
  value: number | null;
  onChange: (value: number | null) => void;
  onManualRefresh: () => void;
}

// Sensor polling interval, shown inside the clock card in System mode
function RefreshRateControl({ value, onChange, onManualRefresh }: RefreshRateControlProps) {
  return (
    <div className="sys-interval-control" role="group" aria-label="Refresh rate">
      <div className="sys-interval-label">
        <ClockClockwise />
        Refresh:
      </div>
      <div className="segmented-control">
        {REFRESH_RATE_OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            className={`seg-btn${value === option.value ? ' active' : ''}`}
            onClick={() => onChange(option.value)}
            aria-pressed={value === option.value}
          >
            {option.label}
          </button>
        ))}
      </div>
      {value === null && (
        <button
          type="button"
          className="refresh-rate-manual-btn"
          onClick={onManualRefresh}
          aria-label="Refresh now"
          title="Refresh now"
        >
          <ArrowClockwise />
        </button>
      )}
    </div>
  );
}

export default RefreshRateControl;
