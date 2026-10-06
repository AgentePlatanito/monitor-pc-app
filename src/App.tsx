import { useState } from 'react';
import { WifiSlash } from '@phosphor-icons/react';
import './App.css';
import ClockCard from './components/ClockCard';
import WeatherCard from './components/WeatherCard';
import CpuCard from './components/CpuCard';
import GpuCard from './components/GpuCard';
import RamCard from './components/RamCard';
import StorageCard from './components/StorageCard';
import PowerCoolCard from './components/PowerCoolCard';
import NetworkCard from './components/NetworkCard';
import FullscreenToggle from './components/FullscreenToggle';
import GaugeDefs from './components/GaugeDefs';
import RefreshRateControl from './components/RefreshRateControl';
import { useSensorData } from './hooks/useSensorData';
import { useWeather } from './hooks/useWeather';

const SKELETON_MODULES = [
  'module-cpu',
  'module-gpu',
  'module-ram',
  'module-storage',
  'module-power',
  'module-network',
];

function App() {
  const [refreshRate, setRefreshRate] = useState<number | null>(1000);
  const { data, status, refresh } = useSensorData(refreshRate);
  const weather = useWeather();

  if (status === 'loading' || !data) {
    return (
      <>
        <GaugeDefs />
        <header className="app-header">
          <FullscreenToggle />
          <RefreshRateControl value={refreshRate} onChange={setRefreshRate} onManualRefresh={refresh} />
        </header>
        <div className="dashboard">
          <ClockCard />
          <WeatherCard weather={weather} />
          {SKELETON_MODULES.map((moduleClass) => (
            <div key={moduleClass} className={`card ${moduleClass} skeleton-card`} />
          ))}
        </div>
      </>
    );
  }

  return (
    <>
      <GaugeDefs />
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
        <ClockCard />
        <WeatherCard weather={weather} />
        <CpuCard metrics={data.cpu} />
        <GpuCard metrics={data.gpu} />
        <RamCard metrics={data.ram} />
        <StorageCard metrics={data.storage} />
        <PowerCoolCard metrics={data.powerCool} />
        <NetworkCard metrics={data.network} />
      </div>
    </>
  );
}

export default App;
