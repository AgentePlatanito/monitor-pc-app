import type { Icon } from '@phosphor-icons/react';
import { CornersIn, CornersOut, Cpu, House, ListChecks, Note, Timer, VideoCamera } from '@phosphor-icons/react';
import { useFullscreen } from '../hooks/useFullscreen';
import { formatTime } from '../hooks/usePomodoroTimer';
import type { AppView } from '../App';
import type { PomodoroState } from '../types/pomodoro';

const DOCK_ITEMS: { view: AppView; label: string; icon: Icon }[] = [
  { view: 'home', label: 'Home', icon: House },
  { view: 'tasks', label: 'Tasks', icon: ListChecks },
  { view: 'notes', label: 'Notes', icon: Note },
  { view: 'system', label: 'System', icon: Cpu },
  { view: 'pomodoro', label: 'Focus', icon: Timer },
  { view: 'camera', label: 'Camera', icon: VideoCamera },
];
// Same order as SHORTCUT_CYCLE_VIEWS. Keys has no button: only Alt+K opens it
// (spec 22), and then no button is active.

interface SideDockProps {
  view: AppView;
  onSelect: (view: AppView) => void;
  pomodoro: PomodoroState; // drives the Focus button's session indicator
}

function SideDock({ view, onSelect, pomodoro }: SideDockProps) {
  const fullscreen = useFullscreen();
  const sessionPhase = pomodoro.phase === 'focus' || pomodoro.phase === 'rest' ? pomodoro.phase : null;

  return (
    <nav className="dock" aria-label="Main navigation">
      {DOCK_ITEMS.map(({ view: itemView, label, icon: ItemIcon }) => {
        // While a Pomodoro session is active (running or paused) the Focus
        // button shows its countdown instead of the label, from any view
        const showSession = itemView === 'pomodoro' && sessionPhase !== null;

        return (
          <button
            key={itemView}
            type="button"
            className={`dock-btn${view === itemView ? ' active' : ''}`}
            onClick={() => onSelect(itemView)}
            aria-current={view === itemView ? 'page' : undefined}
            aria-label={showSession ? `${label} (${sessionPhase} ${formatTime(pomodoro.timeRemainingSeconds)})` : undefined}
          >
            <ItemIcon />
            {showSession ? (
              <span className="dock-session">
                <span
                  className={`dock-session-dot is-${sessionPhase}${pomodoro.isRunning ? '' : ' is-paused'}`}
                />
                {formatTime(pomodoro.timeRemainingSeconds)}
              </span>
            ) : (
              <span>{label}</span>
            )}
          </button>
        );
      })}

      {/* No fullscreen API at all (e.g. iPhone Safari): a button that can't
          work would just look broken, so it's hidden */}
      {fullscreen.isSupported && (
        <>
          <div className="dock-divider" />
          <button
            type="button"
            className="dock-btn"
            onClick={fullscreen.toggle}
            aria-label={fullscreen.isFullscreen ? 'Exit full screen' : 'Enter full screen'}
          >
            {fullscreen.isFullscreen ? <CornersIn /> : <CornersOut />}
            <span>{fullscreen.isFullscreen ? 'Exit' : 'Full'}</span>
          </button>
        </>
      )}
    </nav>
  );
}

export default SideDock;
