import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface DonutChartProps {
  value: number;
  max: number;
  color: string;
  unit: string;
  label: string;
}

const RADIUS = 40;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

function DonutChart({ value, max, color, unit, label }: DonutChartProps) {
  const ratio = Math.min(Math.max(value / max, 0), 1);
  const dashoffset = CIRCUMFERENCE * (1 - ratio);
  const animatedValue = useAnimatedNumber(value);
  const animatedMax = useAnimatedNumber(max);

  return (
    <div className="donut-container" aria-label={label}>
      <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
        <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--bar-bg)" strokeWidth="8" />
        <circle
          className="donut-ring-fill"
          cx="50"
          cy="50"
          r={RADIUS}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={dashoffset}
          strokeLinecap="round"
        />
      </svg>
      <div className="donut-text">
        <div className="donut-val">
          {animatedValue.toFixed(1)}
          <span style={{ fontSize: '0.65em' }}>{unit}</span>
        </div>
        <div className="donut-total">of {animatedMax.toFixed(1)} {unit}</div>
      </div>
    </div>
  );
}

export default DonutChart;
