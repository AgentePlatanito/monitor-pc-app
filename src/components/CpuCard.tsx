import { Cpu } from '@phosphor-icons/react';
import type { CpuMetrics } from '../types/dashboard';
import { CPU_CLOCK_FLOOR_MHZ, scalePercent } from '../constants/sensorScales';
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
        <Gauge value={metrics.usagePercent} max={100} gradientId="cpuGrad" label="USAGE" unit="%" />
        <div className="stats-container gauge-stats">
          <StatBar
            label="Temperature"
            value={metrics.temperatureC}
            unit="°C"
            percent={metrics.temperatureC}
            background="linear-gradient(90deg, var(--cpu-color), #ffeb3b)"
          />
          <StatBar
            label="Clock Speed"
            value={metrics.clockMHz}
            unit="MHz"
            percent={scalePercent(metrics.clockMHz, metrics.clockMaxMHz, CPU_CLOCK_FLOOR_MHZ)}
            background="var(--cpu-color)"
          />
        </div>
      </div>
    </div>
  );
}

export default CpuCard;
