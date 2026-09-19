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
          <div className="fan-row">
            <Fan className="fan-icon" />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="stat-label" style={{ fontSize: '0.78rem' }}>
                GPU Fan
              </span>
              <span className="stat-val" style={{ fontWeight: 600, fontSize: '1.25rem' }}>
                {animatedFanRpm.toFixed(0)} <span style={{ fontSize: '0.88rem', fontWeight: 400, opacity: 0.7 }}>RPM</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default GpuCard;
