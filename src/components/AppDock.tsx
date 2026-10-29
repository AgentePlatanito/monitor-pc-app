import { createElement, Fragment, useEffect, useState } from 'react';
import { AppWindow, WarningCircle } from '@phosphor-icons/react';
import { resolveAppIcon } from '../constants/appIcons';
import { LAUNCHER_BOUNCE_MS } from '../constants/launcher';
import { useAppLauncher } from '../hooks/useAppLauncher';
import { appIconUrl } from '../services/launcherApi';
import type { LauncherAppDto } from '../types/launcher';

// Bottom dock of programs from launcher.config.json (spec 18), mockup
// resources/liquid_glass_dock.html. Row 3 of the grid in Home (full width); in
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
  onLaunch: (app: LauncherAppDto) => void;
}

function AppIconImage({ app }: { app: LauncherAppDto }) {
  // An image that fails to load (missing file, no Windows icon) falls back to AppWindow.
  const [failed, setFailed] = useState(false);
  const src = app.image ? APP_ICONS_PATH + encodeURIComponent(app.image) : appIconUrl(app.id);

  if (failed) return <AppWindow weight="fill" style={{ color: 'var(--text-main)' }} />;
  // `color` is ignored for images
  return <img src={src} alt="" draggable={false} onError={() => setFailed(true)} />;
}

function AppButton({ app, canLaunch, isPending, onLaunch }: AppButtonProps) {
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

  const className = ['app-btn', isPending && 'is-pending', isBouncing && 'is-bouncing'].filter(Boolean).join(' ');

  return (
    <button
      type="button"
      className={className}
      data-tooltip={canLaunch ? app.name : LAN_TOOLTIP}
      aria-label={app.name}
      aria-busy={isPending || undefined}
      disabled={!canLaunch || isPending}
      onClick={handleClick}
    >
      {app.image || app.autoIcon ? (
        <AppIconImage key={app.image ?? 'auto'} app={app} />
      ) : (
        createElement(resolveAppIcon(app.icon ?? ''), {
          weight: 'fill',
          style: { color: app.color ?? 'var(--text-main)' },
        })
      )}
    </button>
  );
}

export default function AppDock() {
  const { list, pendingIds, error, launch } = useAppLauncher();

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

  return (
    <>
      {/* Must stay right before .app-dock: the CSS shows it with `trigger:hover + .app-dock` */}
      <div className="app-dock-trigger" aria-hidden="true" />
      <div className="app-dock">
        {list.groups.map((group, index) => (
          <Fragment key={group[0].id}>
            {index > 0 && <div className="app-dock-divider" />}
            {group.map((app) => (
              <AppButton
                key={app.id}
                app={app}
                canLaunch={list.canLaunch}
                isPending={pendingIds.has(app.id)}
                onLaunch={(clicked) => void launch(clicked)}
              />
            ))}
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
