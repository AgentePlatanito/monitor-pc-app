import type { ReactNode } from 'react';
import { WifiHigh, DownloadSimple, UploadSimple } from '@phosphor-icons/react';
import type { NetworkMetrics } from '../types/dashboard';
import { useAnimatedNumber } from '../hooks/useAnimatedNumber';

interface NetStatBoxProps {
  icon: ReactNode;
  iconBackground: string;
  iconColor: string;
  label: string;
  value: number;
  unit: string;
}

function NetStatBox({ icon, iconBackground, iconColor, label, value, unit }: NetStatBoxProps) {
  const animatedValue = useAnimatedNumber(value);

  return (
    <div className="net-stat-box">
      <div className="net-icon" style={{ background: iconBackground, color: iconColor }}>
        {icon}
      </div>
      <div>
        <div className="stat-label">{label}</div>
        <div className="net-val-text">
          {animatedValue.toFixed(1)} <span className="net-unit">{unit}</span>
        </div>
      </div>
    </div>
  );
}

const GB_PER_TB = 1024;

// Below 1024 GB → "12.4 GB"; from 1024 GB → "1.50 TB".
function formatTransferred(gigabytes: number): string {
  return gigabytes < GB_PER_TB
    ? `${gigabytes.toFixed(1)} GB`
    : `${(gigabytes / GB_PER_TB).toFixed(2)} TB`;
}

interface NetworkCardProps {
  metrics: NetworkMetrics;
}

function NetworkCard({ metrics }: NetworkCardProps) {
  const animatedTotalGB = useAnimatedNumber(metrics.totalTransferredGB);

  return (
    <div className="card module-network">
      <div className="header">
        <WifiHigh />
        {metrics.nicName}
      </div>
      <div className="net-content">
        <NetStatBox
          icon={<DownloadSimple />}
          iconBackground="rgba(0, 255, 135, 0.1)"
          iconColor="var(--cpu-color)"
          label="Download"
          value={metrics.downloadMbps}
          unit="Mbps"
        />
        <NetStatBox
          icon={<UploadSimple />}
          iconBackground="rgba(208, 61, 255, 0.1)"
          iconColor="var(--ram-color)"
          label="Upload"
          value={metrics.uploadMbps}
          unit="Mbps"
        />
        <div className="net-total-row">
          <span className="stat-label">Total transferred</span>
          <span className="net-total-val">{formatTransferred(animatedTotalGB)}</span>
        </div>
      </div>
    </div>
  );
}

export default NetworkCard;
