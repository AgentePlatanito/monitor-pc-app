import { useCallback, useState, type ReactNode } from 'react';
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
import TasksCard from './components/TasksCard';
import NotesCard from './components/NotesCard';
import ShortcutsCard from './components/ShortcutsCard';
import AppDock from './components/AppDock';
import SideDock from './components/SideDock';
import GaugeDefs from './components/GaugeDefs';
import RefreshRateControl from './components/RefreshRateControl';
import { useSensorData } from './hooks/useSensorData';
import { useWeather } from './hooks/useWeather';
import { useDesktopNotifications } from './hooks/useDesktopNotifications';
import { useFullscreen } from './hooks/useFullscreen';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { isPanelOpen } from './hooks/usePanelDismiss';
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

export type AppView = 'home' | 'tasks' | 'notes' | 'system' | 'pomodoro' | 'camera' | 'shortcuts';

const VIEW_PARAM = 'view';

// `?view=tasks` is left by the Google sign-in started from the Tasks card
// (spec 15). Read once when the module loads (not in a state initializer,
// which StrictMode may run twice) and removed from the URL right away.
function readViewParam(): AppView | null {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(VIEW_PARAM)) return null;
  const value = url.searchParams.get(VIEW_PARAM);
  url.searchParams.delete(VIEW_PARAM);
  window.history.replaceState(window.history.state, '', url);
  return value === 'tasks' ? 'tasks' : null;
}

const INITIAL_VIEW_PARAM = readViewParam();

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
  // closed) opens Home. The only exception is coming back from the Tasks
  // sign-in (`?view=tasks`), which opens Tasks.
  const [view, setView] = useState<AppView>(() => {
    if (INITIAL_VIEW_PARAM === 'tasks') return 'tasks';
    return pomodoro.state.phase === 'focus' || pomodoro.state.phase === 'rest' ? 'pomodoro' : 'home';
  });
  const [refreshRate, setRefreshRate] = useState<number | null>(1000);
  const { data, status, refresh } = useSensorData(refreshRate, view === 'system');
  const weather = useWeather();
  const fullscreen = useFullscreen();

  const handlePlayPause = () => {
    if (pomodoro.state.isRunning) {
      pomodoro.pause();
      return;
    }
    requestPermissionIfNeeded();
    pomodoro.start();
  };

  // Alt+A waiting for Notes to load: leaving Notes before it opens drops it
  const [newNoteRequested, setNewNoteRequested] = useState(false);
  const clearNewNoteRequest = useCallback(() => setNewNoteRequested(false), []);

  const selectView = (nextView: AppView) => {
    // Changing view would unmount an open panel and lose its draft
    if (isPanelOpen()) return;
    setView(nextView);
    if (nextView !== 'notes') clearNewNoteRequest();
  };

  // The view Alt+K returns to from Keys, and where Alt+1 / Alt+2 count from
  // while in Keys (spec 22). Never 'shortcuts': only Alt+K enters Keys.
  const [viewBeforeShortcuts, setViewBeforeShortcuts] = useState<AppView>('home');

  const toggleShortcuts = () => {
    if (view === 'shortcuts') {
      selectView(viewBeforeShortcuts);
      return;
    }
    setViewBeforeShortcuts(view);
    selectView('shortcuts');
  };

  useGlobalShortcuts({
    cycleView: view === 'shortcuts' ? viewBeforeShortcuts : view,
    onSelectView: selectView,
    onToggleShortcuts: toggleShortcuts,
    onNewNote: () => {
      setView('notes');
      setNewNoteRequested(true);
    },
    onTogglePomodoro: handlePlayPause,
    canToggleFullscreen: fullscreen.isSupported,
    onToggleFullscreen: fullscreen.toggle,
  });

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
  } else if (view === 'tasks') {
    modules = (
      <>
        <TasksCard />
        {clockCard}
      </>
    );
  } else if (view === 'notes') {
    modules = (
      <>
        <NotesCard newNoteRequested={newNoteRequested} onNewNoteHandled={clearNewNoteRequest} />
        {clockCard}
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
  } else if (view === 'shortcuts') {
    modules = (
      <>
        <ShortcutsCard />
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
      <SideDock view={view} onSelect={selectView} pomodoro={pomodoro.state} />
      <div className="dashboard" data-mode={view}>
        {modules}
        <AppDock view={view} />
      </div>
    </>
  );
}

export default App;
