import { createElement, Fragment, useEffect, useState, type CSSProperties } from 'react';
import { AppWindow, WarningCircle } from '@phosphor-icons/react';
import type { AppView } from '../App';
import { resolveAppIcon } from '../constants/appIcons';
import { LAUNCHER_BOUNCE_MS } from '../constants/launcher';
import { useAppLauncher } from '../hooks/useAppLauncher';
import { useRunningApps } from '../hooks/useRunningApps';
import { appIconUrl } from '../services/launcherApi';
import type { LauncherAppDto, LauncherItemDto } from '../types/launcher';
import AppFolder from './AppFolder';

// Bottom dock of programs from launcher.config.json (spec 18), mockup
// resources/liquid_glass_dock.html. Folders (spec 19) are AppFolder buttons;
// programs open on the PC (and folders holding one) get a dot (.is-running). Row 3 of the grid in Home (full width); in
// the other modes it floats hidden below the screen and rises after 0.3 s over
// .app-dock-trigger (an invisible 40px strip along the bottom edge) or on
// keyboard focus. Only shown from 1400px up (App.css).

const LAN_TOOLTIP = 'Only available on the PC';
// Own logos dropped in public/app-icons/ (`image` in launcher.config.json)
const APP_ICONS_PATH = '/app-icons/';

interface AppButtonProps {
  app: LauncherAppDto;
  canLaunch: boolean;
  isPending: boolean;
  isRunning: boolean; // only visual: a click still launches
  onLaunch: (app: LauncherAppDto) => void;
}

function AppIconImage({ item }: { item: LauncherItemDto }) {
  // An image that fails to load (missing file, no Windows icon) falls back to AppWindow.
  const [failed, setFailed] = useState(false);
  const src = item.image ? APP_ICONS_PATH + encodeURIComponent(item.image) : appIconUrl(item.id);

  if (failed) return <AppWindow weight="fill" style={{ color: 'var(--text-main)' }} />;
  // `color` is ignored for images
  return <img src={src} alt="" draggable={false} onError={() => setFailed(true)} />;
}

/** Icon of a program or folder: image / Windows icon, or Phosphor in its color. */
function ItemIcon({ item }: { item: LauncherItemDto }) {
  if (item.image || (item.kind === 'app' && item.autoIcon)) {
    return <AppIconImage key={item.image ?? 'auto'} item={item} />;
  }
  return createElement(resolveAppIcon(item.icon ?? ''), {
    weight: 'fill',
    style: { color: item.color ?? 'var(--text-main)' },
  });
}

function AppButton({ app, canLaunch, isPending, isRunning, onLaunch }: AppButtonProps) {
  const [isBouncing, setIsBouncing] = useState(false);

  useEffect(() => {
    if (!isBouncing) return;
    const timeoutId = setTimeout(() => setIsBouncing(false), LAUNCHER_BOUNCE_MS);
    return () => clearTimeout(timeoutId);
  }, [isBouncing]);

  const handleClick = () => {
    setIsBouncing(true);
    onLaunch(app);
  };

  const className = ['app-btn', isPending && 'is-pending', isBouncing && 'is-bouncing', isRunning && 'is-running']
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      className={className}
      style={app.color ? ({ '--app-color': app.color } as CSSProperties) : undefined}
      data-tooltip={canLaunch ? app.name : LAN_TOOLTIP}
      aria-label={app.name}
      aria-busy={isPending || undefined}
      disabled={!canLaunch || isPending}
      onClick={handleClick}
    >
      <ItemIcon item={app} />
    </button>
  );
}

interface AppDockProps {
  view: AppView; // a mode change closes the open folder
}

export default function AppDock({ view }: AppDockProps) {
  const { list, pendingIds, error, launchCount, launch } = useAppLauncher();
  const runningIds = useRunningApps(list?.status === 'ok' && list.canLaunch, launchCount);
  // Only one folder open at a time
  const [openFolderId, setOpenFolderId] = useState<string | null>(null);
  const [lastView, setLastView] = useState(view);
  if (view !== lastView) {
    setLastView(view);
    setOpenFolderId(null);
  }

  if (!list || list.status === 'missing') return null;

  if (list.status === 'invalid') {
    return (
      <>
        <div className="app-dock-trigger" aria-hidden="true" />
        <div className="app-dock">
          <div
            className="app-dock-invalid"
            role="status"
            tabIndex={0}
            data-tooltip={list.error}
            aria-label={`launcher.config.json is invalid: ${list.error}`}
          >
            <WarningCircle weight="fill" />
            launcher.config.json is invalid
          </div>
        </div>
      </>
    );
  }

  if (list.groups.length === 0) return null;

  const renderApp = (app: LauncherAppDto) => (
    <AppButton
      key={app.id}
      app={app}
      canLaunch={list.canLaunch}
      isPending={pendingIds.has(app.id)}
      isRunning={runningIds.has(app.id)}
      onLaunch={(clicked) => {
        // Any launch (from a folder or from the dock) closes the open folder, like a menu
        setOpenFolderId(null);
        void launch(clicked);
      }}
    />
  );

  return (
    <>
      {/* Must stay right before .app-dock: the CSS shows it with `trigger:hover + .app-dock` */}
      <div className="app-dock-trigger" aria-hidden="true" />
      <div className="app-dock">
        {list.groups.map((group, index) => (
          <Fragment key={group[0].id}>
            {index > 0 && <div className="app-dock-divider" />}
            {group.map((item) =>
              item.kind === 'folder' ? (
                <AppFolder
                  key={item.id}
                  folder={item}
                  icon={<ItemIcon item={item} />}
                  isOpen={openFolderId === item.id}
                  isRunning={item.apps.some((app) => runningIds.has(app.id))}
                  onToggle={() => setOpenFolderId((open) => (open === item.id ? null : item.id))}
                  onClose={() => setOpenFolderId(null)}
                >
                  {item.apps.map((app) => renderApp(app))}
                </AppFolder>
              ) : (
                renderApp(item)
              ),
            )}
          </Fragment>
        ))}

        {/* Failed launch: closes by itself after LAUNCHER_ERROR_TOAST_MS (hook) */}
        {error && (
          <div className="launcher-toast" role="alert">
            <WarningCircle />
            {error}
          </div>
        )}
      </div>
    </>
  );
}
