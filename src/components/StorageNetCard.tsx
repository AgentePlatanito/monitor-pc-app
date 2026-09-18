import { HardDrives, Thermometer, ArrowsDownUp } from '@phosphor-icons/react';
import type { StorageMetrics } from '../types/dashboard';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface StorageNetCardProps {
  metrics: StorageMetrics;
}

function StorageNetCard({ metrics }: StorageNetCardProps) {
  const animatedTemperatureC = useAnimatedNumber(metrics.temperatureC);
  const animatedReadRateKBs = useAnimatedNumber(metrics.readRateKBs);
  const animatedWriteRateKBs = useAnimatedNumber(metrics.writeRateKBs);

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
              ↓ {animatedReadRateKBs.toFixed(1)} KB/s
            </span>
            <span className="stat-val" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              ↑ {animatedWriteRateKBs.toFixed(1)} KB/s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StorageNetCard;
