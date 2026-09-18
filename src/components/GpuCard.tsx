import { GraphicsCard } from '@phosphor-icons/react';
import type { GpuMetrics } from '../types/dashboard';
import Gauge from './Gauge';
import StatBar from './StatBar';

interface GpuCardProps {
  metrics: GpuMetrics;
}

function GpuCard({ metrics }: GpuCardProps) {
  return (
    <div className="card module-gpu">
      <div className="header">
        <GraphicsCard />
        GPU
      </div>
      <div className="top-module-content">
        <Gauge value={metrics.usagePercent} max={100} color="var(--gpu-color)" label="USAGE" unit="%" />
        <div className="stats-container">
          <StatBar
            label="Temperature"
            value={metrics.temperatureC}
            unit="°C"
            percent={metrics.temperatureC}
            background="linear-gradient(90deg, var(--gpu-color), #ff2a55)"
          />
          <StatBar
            label="VRAM Used"
            value={metrics.vramUsedMB}
            unit="MB"
            percent={(metrics.vramUsedMB / metrics.vramTotalMB) * 100}
            background="var(--gpu-color)"
          />
        </div>
      </div>
    </div>
  );
}

export default GpuCard;
