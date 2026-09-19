import { useState } from 'react';
import { WifiSlash } from '@phosphor-icons/react';
import './App.css';
import CpuCard from './components/CpuCard';
import GpuCard from './components/GpuCard';
import RamCard from './components/RamCard';
import StorageNetCard from './components/StorageNetCard';
import PowerCoolCard from './components/PowerCoolCard';
import FullscreenToggle from './components/FullscreenToggle';
import RefreshRateControl from './components/RefreshRateControl';
import { useSensorData } from './hooks/useSensorData';

const SKELETON_MODULES = ['module-cpu', 'module-gpu', 'module-ram', 'module-storage', 'module-power'];

function App() {
  const [refreshRate, setRefreshRate] = useState<number | null>(1000);
  const { data, status, refresh } = useSensorData(refreshRate);

  if (status === 'loading' || !data) {
    return (
      <>
        <header className="app-header">
          <FullscreenToggle />
          <RefreshRateControl value={refreshRate} onChange={setRefreshRate} onManualRefresh={refresh} />
        </header>
        <div className="dashboard">
          {SKELETON_MODULES.map((moduleClass) => (
            <div key={moduleClass} className={`card ${moduleClass} skeleton-card`} />
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <header className="app-header">
        <FullscreenToggle />
        <div className="app-header-right">
          {status === 'disconnected' && (
            <div className="disconnected-badge" role="status">
              <WifiSlash />
              Disconnected
            </div>
          )}
          <RefreshRateControl value={refreshRate} onChange={setRefreshRate} onManualRefresh={refresh} />
        </div>
      </header>
      <div className="dashboard">
        <CpuCard metrics={data.cpu} />
        <GpuCard metrics={data.gpu} />
        <RamCard metrics={data.ram} />
        <StorageNetCard metrics={data.storage} />
        <PowerCoolCard metrics={data.powerCool} />
      </div>
    </>
  );
}

export default App;
