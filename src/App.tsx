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
import PomodoroCard from './components/PomodoroCard';
import CameraCard from './components/CameraCard';
import FullscreenToggle from './components/FullscreenToggle';
import GaugeDefs from './components/GaugeDefs';
import RefreshRateControl from './components/RefreshRateControl';
import { useSensorData } from './hooks/useSensorData';
import { useWeather } from './hooks/useWeather';
import { useDesktopNotifications } from './hooks/useDesktopNotifications';
import { usePomodoroTimer } from './hooks/usePomodoroTimer';

const NOTIFICATION_TITLE = 'Pomodoro Timer';

const SKELETON_MODULES = [
  'module-cpu',
  'module-gpu',
  'module-ram',
  'module-storage',
  'module-power',
  'module-network',
];

type AppView = 'dashboard' | 'pomodoro' | 'camera';

function App() {
  // Lives in App (not PomodoroCard) so the timer, sounds and notifications
  // keep running while the sensor dashboard is shown.
  const { permissionState, notify, requestPermissionIfNeeded } = useDesktopNotifications();
  const pomodoro = usePomodoroTimer({
    onPhaseTransition: (event, context) => {
      if (event === 'focus-end') {
        notify(NOTIFICATION_TITLE, 'Focus finished, starting Rest', 'rest');
      } else if (event === 'rest-end') {
        notify(NOTIFICATION_TITLE, `Rest finished, starting Focus (Rep ${context.currentRep})`, 'focus');
      } else {
        notify(NOTIFICATION_TITLE, 'Session complete!', 'done');
      }
    },
  });

  // The view itself is never persisted: it is derived from the restored timer
  // phase, so an active (running or paused) session reopens the Pomodoro view.
  // A session that reached 'done' while the tab was closed opens the dashboard.
  const [view, setView] = useState<AppView>(() =>
    pomodoro.state.phase === 'focus' || pomodoro.state.phase === 'rest' ? 'pomodoro' : 'dashboard',
  );
  const [refreshRate, setRefreshRate] = useState<number | null>(1000);
  const { data, status, refresh } = useSensorData(refreshRate, view === 'dashboard');
  const weather = useWeather();

  const handlePlayPause = () => {
    if (pomodoro.state.isRunning) {
      pomodoro.pause();
      return;
    }
    requestPermissionIfNeeded();
    pomodoro.start();
  };

  const clockCard = <ClockCard onPomodoroClick={() => setView('pomodoro')} pomodoro={pomodoro.state} />;

  // Rendered regardless of sensor status: polling is paused in this view
  if (view === 'pomodoro') {
    return (
      <>
        <GaugeDefs />
        <header className="app-header">
          <FullscreenToggle />
        </header>
        <div className="dashboard pomodoro-mode">
          <PomodoroCard
            settings={pomodoro.settings}
            state={pomodoro.state}
            notificationsAvailable={permissionState !== 'denied' && permissionState !== 'unsupported'}
            onPlayPause={handlePlayPause}
            onReset={pomodoro.reset}
            onSkip={pomodoro.skip}
            onUpdateSettings={pomodoro.updateSettings}
            onBack={() => setView('dashboard')}
          />
          {clockCard}
          <WeatherCard weather={weather} />
        </div>
      </>
    );
  }

  // Same as the Pomodoro view: sensor cards unmounted and polling paused
  if (view === 'camera') {
    return (
      <>
        <GaugeDefs />
        <header className="app-header">
          <FullscreenToggle />
        </header>
        <div className="dashboard camera-mode">
          <CameraCard onBack={() => setView('dashboard')} />
          {clockCard}
          <WeatherCard weather={weather} />
        </div>
      </>
    );
  }

  if (status === 'loading' || !data) {
    return (
      <>
        <GaugeDefs />
        <header className="app-header">
          <FullscreenToggle />
          <RefreshRateControl value={refreshRate} onChange={setRefreshRate} onManualRefresh={refresh} />
        </header>
        <div className="dashboard">
          {clockCard}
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
        {clockCard}
        <WeatherCard weather={weather} />
        <CpuCard metrics={data.cpu} />
        <GpuCard metrics={data.gpu} />
        <RamCard metrics={data.ram} />
        <StorageCard metrics={data.storage} />
        <PowerCoolCard metrics={data.powerCool} />
        <NetworkCard metrics={data.network} onCameraClick={() => setView('camera')} />
      </div>
    </>
  );
}

export default App;
