import { GraphicsCard, Fan } from '@phosphor-icons/react';
import type { GpuMetrics } from '../types/dashboard';
import Gauge from './Gauge';
import StatBar from './StatBar';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface GpuCardProps {
  metrics: GpuMetrics;
}

function GpuCard({ metrics }: GpuCardProps) {
  const animatedFanRpm = useAnimatedNumber(metrics.fanRpm);

  return (
    <div className="card module-gpu">
      <div className="header">
        <GraphicsCard />
        GPU
      </div>
      <div className="top-module-content">
        <Gauge value={metrics.usagePercent} max={100} gradientId="gpuGrad" label="USAGE" unit="%" />
        <div className="stats-container gauge-stats">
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
          <div className="stat-row gpu-fan-row">
            <div className="stat-header gpu-fan-header">
              <Fan className="gpu-fan-icon" />
              <span className="stat-label gpu-fan-label">GPU Fan</span>
              <span className="stat-val gpu-fan-val">{animatedFanRpm.toFixed(0)} RPM</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GpuCard;
