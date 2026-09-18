import { WifiSlash } from '@phosphor-icons/react';
import './App.css';
import CpuCard from './components/CpuCard';
import GpuCard from './components/GpuCard';
import RamCard from './components/RamCard';
import StorageNetCard from './components/StorageNetCard';
import PowerCoolCard from './components/PowerCoolCard';
import FullscreenToggle from './components/FullscreenToggle';
import { useSensorData } from './hooks/useSensorData';

const SKELETON_MODULES = ['module-cpu', 'module-gpu', 'module-ram', 'module-storage', 'module-power'];

function App() {
  const { data, status } = useSensorData();

  if (status === 'loading' || !data) {
    return (
      <>
        <FullscreenToggle />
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
      <FullscreenToggle />
      {status === 'disconnected' && (
        <div className="disconnected-badge" role="status">
          <WifiSlash />
          Disconnected
        </div>
      )}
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
