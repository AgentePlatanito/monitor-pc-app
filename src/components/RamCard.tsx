import { Memory } from '@phosphor-icons/react';
import type { RamMetrics } from '../types/dashboard';
import DonutChart from './DonutChart';

interface RamCardProps {
  metrics: RamMetrics;
}

function RamCard({ metrics }: RamCardProps) {
  return (
    <div className="card module-ram">
      <div className="header">
        <Memory />
        RAM
      </div>
      <div className="ram-content">
        <DonutChart
          value={metrics.usedGB}
          max={metrics.totalGB}
          color="var(--ram-color)"
          unit="GB"
          label="RAM used"
        />
      </div>
    </div>
  );
}

export default RamCard;
