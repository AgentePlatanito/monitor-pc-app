import { useState, type ReactNode } from 'react';
import { WifiSlash } from '@phosphor-icons/react';
import './App.css';
import ClockCard from './components/ClockCard';
import CpuCard from './components/CpuCard';
import GpuCard from './components/GpuCard';
import RamCard from './components/RamCard';
import StorageCard from './components/StorageCard';
import PowerCoolCard from './components/PowerCoolCard';
import NetworkCard from './components/NetworkCard';
import PomodoroCard from './components/PomodoroCard';
import CameraCard from './components/CameraCard';
import CalendarCard from './components/CalendarCard';
import SideDock from './components/SideDock';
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

export type AppView = 'home' | 'system' | 'pomodoro' | 'camera';

function App() {
  // Lives in App (not PomodoroCard) so the timer, sounds and notifications
  // keep running while another view is shown.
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
  // Anything else (including a session that reached 'done' while the tab was
  // closed) opens Home.
  const [view, setView] = useState<AppView>(() =>
    pomodoro.state.phase === 'focus' || pomodoro.state.phase === 'rest' ? 'pomodoro' : 'home',
  );
  const [refreshRate, setRefreshRate] = useState<number | null>(1000);
  const { data, status, refresh } = useSensorData(refreshRate, view === 'system');
  const weather = useWeather();

  const handlePlayPause = () => {
    if (pomodoro.state.isRunning) {
      pomodoro.pause();
      return;
    }
    requestPermissionIfNeeded();
    pomodoro.start();
  };

  // Disconnected badge + refresh rate live inside the clock card, and only in
  // System, the one mode where sensors are polled
  const systemControls =
    view === 'system' ? (
      <>
        {status === 'disconnected' && (
          <div className="disconnected-badge" role="status">
            <WifiSlash />
            Disconnected
          </div>
        )}
        <RefreshRateControl value={refreshRate} onChange={setRefreshRate} onManualRefresh={refresh} />
      </>
    ) : undefined;

  const clockCard = <ClockCard view={view} weather={weather} systemControls={systemControls} />;

  // Only the active view's modules are mounted, so sensor cards, the camera
  // stream and sensor polling never run outside their own view.
  let modules: ReactNode;

  if (view === 'home') {
    modules = (
      <>
        {clockCard}
        <CalendarCard />
      </>
    );
  } else if (view === 'pomodoro') {
    modules = (
      <>
        <PomodoroCard
          settings={pomodoro.settings}
          state={pomodoro.state}
          notificationsAvailable={permissionState !== 'denied' && permissionState !== 'unsupported'}
          onPlayPause={handlePlayPause}
          onReset={pomodoro.reset}
          onSkip={pomodoro.skip}
          onUpdateSettings={pomodoro.updateSettings}
        />
        {clockCard}
      </>
    );
  } else if (view === 'camera') {
    modules = (
      <>
        <CameraCard />
        {clockCard}
      </>
    );
  } else {
    modules =
      status === 'loading' || !data ? (
        <>
          {clockCard}
          {SKELETON_MODULES.map((moduleClass) => (
            <div key={moduleClass} className={`card ${moduleClass} skeleton-card`} />
          ))}
        </>
      ) : (
        <>
          {clockCard}
          <CpuCard metrics={data.cpu} />
          <GpuCard metrics={data.gpu} />
          <RamCard metrics={data.ram} />
          <StorageCard metrics={data.storage} />
          <PowerCoolCard metrics={data.powerCool} />
          <NetworkCard metrics={data.network} />
        </>
      );
  }

  return (
    <>
      <GaugeDefs />
      <SideDock view={view} onSelect={setView} pomodoro={pomodoro.state} />
      <div className="dashboard" data-mode={view}>
        {modules}
      </div>
    </>
  );
}

export default App;
