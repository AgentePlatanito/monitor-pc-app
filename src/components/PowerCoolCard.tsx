import { Lightning, Fan } from '@phosphor-icons/react';
import type { PowerCoolMetrics } from '../types/dashboard';
import StatBar from './StatBar';

interface PowerCoolCardProps {
  metrics: PowerCoolMetrics;
}

function PowerCoolCard({ metrics }: PowerCoolCardProps) {
  return (
    <div className="card module-power">
      <div className="header">
        <Lightning />
        Power & Cool
      </div>
      <div className="power-content">
        <StatBar
          label="CPU Pwr"
          valueDisplay={`${metrics.cpuPowerW.toFixed(1)} W`}
          percent={metrics.cpuPowerW}
          background="var(--cpu-color)"
          barHeight={6}
        />
        <StatBar
          label="GPU Pwr"
          valueDisplay={`${metrics.gpuPowerW.toFixed(1)} W`}
          percent={metrics.gpuPowerW}
          background="var(--gpu-color)"
          barHeight={6}
        />
        <div className="fan-row">
          <Fan className="fan-icon" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="stat-label" style={{ fontSize: '0.7rem' }}>
              {metrics.fanLabel}
            </span>
            <span className="stat-val" style={{ fontWeight: 600, fontSize: '1.1rem' }}>
              {metrics.fanRpm} <span style={{ fontSize: '0.8rem', fontWeight: 400, opacity: 0.7 }}>RPM</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PowerCoolCard;
