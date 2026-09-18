interface GaugeProps {
  value: number;
  max: number;
  color: string;
  label: string;
  unit: string;
}

// Arc path length for "M 10 45 A 35 35 0 0 1 90 45" is ~110 units.
const ARC_LENGTH = 110;

function Gauge({ value, max, color, label, unit }: GaugeProps) {
  const ratio = Math.min(Math.max(value / max, 0), 1);
  const dashoffset = ARC_LENGTH * (1 - ratio);

  return (
    <div className="gauge-container">
      <svg className="gauge-svg" viewBox="0 0 100 50">
        <path
          d="M 10 45 A 35 35 0 0 1 90 45"
          fill="none"
          stroke="var(--bar-bg)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          d="M 10 45 A 35 35 0 0 1 90 45"
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={dashoffset}
        />
      </svg>
      <div className="gauge-text">
        <div className="gauge-value">
          {value}
          <span style={{ fontSize: '0.6em' }}>{unit}</span>
        </div>
        <div className="gauge-label">{label}</div>
      </div>
    </div>
  );
}

export default Gauge;
