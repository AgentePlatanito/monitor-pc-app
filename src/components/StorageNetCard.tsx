import { HardDrives, Thermometer, ArrowsDownUp } from '@phosphor-icons/react';
import type { StorageNetMetrics } from '../types/dashboard';

interface StorageNetCardProps {
  metrics: StorageNetMetrics;
}

function StorageNetCard({ metrics }: StorageNetCardProps) {
  return (
    <div className="card module-storage">
      <div className="header">
        <HardDrives />
        Storage & Net
      </div>
      <div className="minimal-list">
        <div className="minimal-item">
          <div className="minimal-icon">
            <Thermometer />
          </div>
          <div className="minimal-info">
            <span className="stat-label">Storage Temp</span>
            <span className="stat-val" style={{ fontSize: '1.1rem', fontWeight: 600 }}>
              {metrics.storageTempC.toFixed(1)} °C
            </span>
          </div>
        </div>
        <div className="minimal-item">
          <div className="minimal-icon">
            <ArrowsDownUp />
          </div>
          <div className="minimal-info">
            <span className="stat-val" style={{ fontSize: '0.9rem' }}>
              ↓ {metrics.downloadSpeedKBs.toFixed(1)} KB/s
            </span>
            <span className="stat-val" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
              ↑ {metrics.uploadSpeedKBs.toFixed(1)} KB/s
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StorageNetCard;
