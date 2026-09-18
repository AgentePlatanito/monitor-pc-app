import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface StatBarProps {
  label: string;
  value: number;
  unit: string;
  decimals?: number;
  percent: number;
  background: string;
  barHeight?: number;
}

function StatBar({ label, value, unit, decimals = 1, percent, background, barHeight = 8 }: StatBarProps) {
  const width = Math.min(Math.max(percent, 0), 100);
  const animatedValue = useAnimatedNumber(value);

  return (
    <div className="stat-row">
      <div className="stat-header">
        <span className="stat-label">{label}</span>
        <span className="stat-val">
          {animatedValue.toFixed(decimals)} {unit}
        </span>
      </div>
      <div className="progress-bar-bg" style={{ height: barHeight }}>
        <div className="progress-bar-fill" style={{ width: `${width}%`, background }} />
      </div>
    </div>
  );
}

export default StatBar;
