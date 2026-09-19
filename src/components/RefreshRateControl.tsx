import { ArrowClockwise } from '@phosphor-icons/react';
import { REFRESH_RATE_OPTIONS } from '../constants/refreshRate';

interface RefreshRateControlProps {
  value: number | null;
  onChange: (value: number | null) => void;
  onManualRefresh: () => void;
}

function RefreshRateControl({ value, onChange, onManualRefresh }: RefreshRateControlProps) {
  return (
    <div className="refresh-rate-control" role="group" aria-label="Tiempo de Refresco">
      <span className="refresh-rate-label">Tiempo de Refresco:</span>
      <div className="refresh-rate-options">
        {REFRESH_RATE_OPTIONS.map((option) => (
          <button
            key={option.label}
            type="button"
            className={`refresh-rate-option${value === option.value ? ' active' : ''}`}
            onClick={() => onChange(option.value)}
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
          aria-label="Actualizar ahora"
          title="Actualizar ahora"
        >
          <ArrowClockwise />
        </button>
      )}
    </div>
  );
}

export default RefreshRateControl;
