import { useCallback, useState } from 'react';
import { notificationIconForPhase } from '../services/notificationIcon';
import type { NotificationPermissionState, PomodoroPhase } from '../types/pomodoro';

// Unlike the original pomodoro-timer-app, permission is never requested on
// mount: the sensor dashboard must not show a prompt on load. The caller
// invokes requestPermissionIfNeeded() from the first Play instead.
export function useDesktopNotifications() {
  const [permissionState, setPermissionState] = useState<NotificationPermissionState>(() => {
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  const requestPermissionIfNeeded = useCallback(() => {
    if (typeof Notification === 'undefined' || Notification.permission !== 'default') return;

    void Notification.requestPermission().then((result) => {
      setPermissionState(result);
    });
  }, []);

  const notify = useCallback(
    (title: string, body: string, phase: PomodoroPhase = 'idle') => {
      if (permissionState !== 'granted') return;
      const notification = new Notification(title, {
        body,
        icon: notificationIconForPhase(phase),
      });
      notification.onclick = () => {
        window.focus();
        notification.close();
      };
    },
    [permissionState],
  );

  return { permissionState, notify, requestPermissionIfNeeded };
}
