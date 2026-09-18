interface StatBarProps {
  label: string;
  valueDisplay: string;
  percent: number;
  background: string;
  barHeight?: number;
}

function StatBar({ label, valueDisplay, percent, background, barHeight = 8 }: StatBarProps) {
  const width = Math.min(Math.max(percent, 0), 100);

  return (
    <div className="stat-row">
      <div className="stat-header">
        <span className="stat-label">{label}</span>
        <span className="stat-val">{valueDisplay}</span>
      </div>
      <div className="progress-bar-bg" style={{ height: barHeight }}>
        <div className="progress-bar-fill" style={{ width: `${width}%`, background }} />
      </div>
    </div>
  );
}

export default StatBar;
