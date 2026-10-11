import type { ReactNode } from 'react';
import { WifiHigh, DownloadSimple, UploadSimple, VideoCamera } from '@phosphor-icons/react';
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

interface NetworkCardProps {
  metrics: NetworkMetrics;
  onCameraClick: () => void;
}

function NetworkCard({ metrics, onCameraClick }: NetworkCardProps) {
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
          label="Download Rate"
          value={metrics.downloadMbps}
          unit="Mbps"
        />
        <NetStatBox
          icon={<UploadSimple />}
          iconBackground="rgba(208, 61, 255, 0.1)"
          iconColor="var(--ram-color)"
          label="Upload Rate"
          value={metrics.uploadMbps}
          unit="Mbps"
        />
        <button type="button" className="toggle-btn btn-camera" onClick={onCameraClick}>
          <VideoCamera />
          View Security Camera
        </button>
      </div>
    </div>
  );
}

export default NetworkCard;
