import { Lightning, Fan } from '@phosphor-icons/react';
import type { PowerCoolMetrics } from '../types/dashboard';
import StatBar from './StatBar';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface PowerCoolCardProps {
  metrics: PowerCoolMetrics;
}

function PowerCoolCard({ metrics }: PowerCoolCardProps) {
  const animatedFanRpm = useAnimatedNumber(metrics.fanRpm);

  return (
    <div className="card module-power">
      <div className="header">
        <Lightning />
        Power & Cooling
      </div>
      <div className="power-content">
        <StatBar
          label="CPU Power"
          value={metrics.cpuPowerW}
          unit="W"
          percent={metrics.cpuPowerW}
          background="var(--cpu-color)"
          barHeight={6}
        />
        <StatBar
          label="GPU Power"
          value={metrics.gpuPowerW}
          unit="W"
          percent={metrics.gpuPowerW}
          background="var(--gpu-color)"
          barHeight={6}
        />
        <div className="fan-row">
          <Fan className="fan-icon" />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span className="stat-label" style={{ fontSize: '0.78rem' }}>
              {metrics.fanLabel}
            </span>
            <span className="stat-val" style={{ fontWeight: 600, fontSize: '1.25rem' }}>
              {animatedFanRpm.toFixed(0)} <span style={{ fontSize: '0.88rem', fontWeight: 400, opacity: 0.7 }}>RPM</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default PowerCoolCard;
