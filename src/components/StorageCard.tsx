import { HardDrives, Thermometer, ArrowsDownUp } from '@phosphor-icons/react';
import type { StorageMetrics } from '../types/dashboard';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface StorageCardProps {
  metrics: StorageMetrics;
}

function StorageCard({ metrics }: StorageCardProps) {
  const animatedTemperatureC = useAnimatedNumber(metrics.temperatureC);
  const animatedReadRateMBs = useAnimatedNumber(metrics.readRateMBs);
  const animatedWriteRateMBs = useAnimatedNumber(metrics.writeRateMBs);

  return (
    <div className="card module-storage">
      <div className="header">
        <HardDrives />
        {metrics.driveName}
      </div>
      <div className="minimal-list">
        <div className="minimal-item">
          <div className="minimal-icon">
            <Thermometer />
          </div>
          <div className="minimal-info">
            <span className="stat-label">Temperature</span>
            <span className="stat-val" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              {animatedTemperatureC.toFixed(1)} °C
            </span>
          </div>
        </div>
        <div className="minimal-item">
          <div className="minimal-icon">
            <ArrowsDownUp />
          </div>
          <div className="minimal-info">
            <span className="stat-val" style={{ fontSize: '0.9rem' }}>
              R: {animatedReadRateMBs.toFixed(1)} MB/s
            </span>
            <span className="stat-val" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              W: {animatedWriteRateMBs.toFixed(1)} MB/s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StorageCard;
