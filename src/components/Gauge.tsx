import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface GaugeProps {
  value: number;
  max: number;
  gradientId: string; // id of a <linearGradient> defined in GaugeDefs
  label: string;
  unit: string;
}

// Semicircle from (10,45) to (90,45): endpoints are 80 apart, so the
// minimum valid radius is 40 (half the chord). Arc length = PI * 40.
const ARC_LENGTH = Math.PI * 40;

function Gauge({ value, max, gradientId, label, unit }: GaugeProps) {
  const ratio = Math.min(Math.max(value / max, 0), 1);
  const dashoffset = ARC_LENGTH * (1 - ratio);
  const animatedValue = useAnimatedNumber(value);

  return (
    <div className="gauge-container">
      <svg className="gauge-svg" viewBox="0 0 100 50">
        <path
          d="M 10 45 A 40 40 0 0 1 90 45"
          fill="none"
          stroke="var(--bar-bg)"
          strokeWidth="8"
          strokeLinecap="round"
        />
        <path
          className="gauge-arc-fill"
          d="M 10 45 A 40 40 0 0 1 90 45"
          fill="none"
          stroke={`url(#${gradientId})`}
          filter="url(#glow)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={ARC_LENGTH}
          strokeDashoffset={dashoffset}
        />
      </svg>
      <div className="gauge-text">
        <div className="gauge-value">
          {animatedValue.toFixed(1)}
          <span className="gauge-unit">{unit}</span>
        </div>
        <div className="gauge-label">{label}</div>
      </div>
    </div>
  );
}

export default Gauge;
