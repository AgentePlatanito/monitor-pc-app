import { HardDrives } from '@phosphor-icons/react';
import type { StorageMetrics } from '../types/dashboard';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

// Same binary factor LibreHardwareMonitor uses for its data sensors.
const GB_PER_TB = 1024;

function formatStorageSize(gb: number): string {
  if (gb < 1000) {
    return `${Math.round(gb)} GB`;
  }
  return `${(gb / GB_PER_TB).toFixed(1)} TB`;
}

interface StorageCardProps {
  metrics: StorageMetrics;
}

function StorageCard({ metrics }: StorageCardProps) {
  const animatedTemperatureC = useAnimatedNumber(metrics.temperatureC);
  const animatedReadRateMBs = useAnimatedNumber(metrics.readRateMBs);
  const animatedWriteRateMBs = useAnimatedNumber(metrics.writeRateMBs);
  const usedPercent = Math.min(Math.max((metrics.usedGB / metrics.totalGB) * 100, 0), 100);
  // The bar reads the temperature directly as a 0-100 scale
  const temperaturePercent = Math.min(Math.max(metrics.temperatureC, 0), 100);

  return (
    <div className="card module-storage">
      <div className="header">
        <HardDrives />
        {metrics.driveName}
      </div>
      <div className="minimal-list">
        <div className="stat-row">
          <div className="stat-header">
            <span className="stat-label">Space Used</span>
            <span className="stat-val">
              {formatStorageSize(metrics.usedGB)} / {formatStorageSize(metrics.totalGB)}
            </span>
          </div>
          <div className="progress-bar-bg" style={{ height: 6 }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${usedPercent}%`, background: 'linear-gradient(90deg, #ffffff, #a0a0a5)' }}
            />
          </div>
        </div>
        <div className="stat-row">
          <div className="stat-header">
            <span className="stat-label">Temperature</span>
            <span className="stat-val">{animatedTemperatureC.toFixed(1)} °C</span>
          </div>
          <div className="progress-bar-bg" style={{ height: 6 }}>
            <div
              className="progress-bar-fill"
              style={{ width: `${temperaturePercent}%`, background: 'linear-gradient(90deg, #00e5ff, #ff2a55)' }}
            />
          </div>
        </div>
        <div className="stats-container storage-io">
          <div className="storage-io-item">
            <span className="stat-label">Read</span>
            <span className="stat-val">{animatedReadRateMBs.toFixed(1)} MB/s</span>
          </div>
          <div className="storage-io-item storage-io-right">
            <span className="stat-label">Write</span>
            <span className="stat-val">{animatedWriteRateMBs.toFixed(1)} MB/s</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StorageCard;
