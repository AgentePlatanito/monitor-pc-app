import { Cpu } from '@phosphor-icons/react';
import type { CpuMetrics } from '../types/dashboard';
import Gauge from './Gauge';
import StatBar from './StatBar';

interface CpuCardProps {
  metrics: CpuMetrics;
}

function CpuCard({ metrics }: CpuCardProps) {
  return (
    <div className="card module-cpu">
      <div className="header">
        <Cpu />
        CPU
      </div>
      <div className="top-module-content">
        <Gauge value={metrics.usagePercent} max={100} color="var(--cpu-color)" label="USAGE" unit="%" />
        <div className="stats-container">
          <StatBar
            label="Temperature"
            valueDisplay={`${metrics.temperatureC.toFixed(1)} °C`}
            percent={metrics.temperatureC}
            background="linear-gradient(90deg, var(--cpu-color), #ffeb3b)"
          />
          <StatBar
            label="Clock Speed"
            valueDisplay={`${metrics.clockMHz.toFixed(1)} MHz`}
            percent={80}
            background="var(--cpu-color)"
          />
        </div>
      </div>
    </div>
  );
}

export default CpuCard;
