import { Memory } from '@phosphor-icons/react';
import type { RamMetrics } from '../types/dashboard';
import Gauge from './Gauge';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface RamCardProps {
  metrics: RamMetrics;
}

function RamCard({ metrics }: RamCardProps) {
  const animatedAvailableGB = useAnimatedNumber(metrics.availableGB);

  return (
    <div className="card module-ram">
      <div className="header">
        <Memory />
        RAM Memory
      </div>
      <div className="top-module-content">
        <Gauge value={metrics.usedGB} max={metrics.totalGB} gradientId="ramGrad" label="CONSUMED" unit="GB" />
        <div className="stats-container gauge-stats ram-stats">
          <div className="ram-available">
            {animatedAvailableGB.toFixed(1)} <span className="ram-available-unit">GB available</span>
          </div>
          <div className="ram-total">Total Capacity: {metrics.totalGB.toFixed(1)} GB</div>
        </div>
      </div>
    </div>
  );
}

export default RamCard;
