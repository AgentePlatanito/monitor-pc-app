import type { PomodoroSettings } from '../types/pomodoro';

export const DEFAULT_POMODORO_SETTINGS: PomodoroSettings = { focusMinutes: 20, restMinutes: 5, totalReps: 4 };

export const POMODORO_SETTING_LIMITS = {
  focusMinutes: { min: 1, max: 120 },
  restMinutes: { min: 1, max: 60 },
  totalReps: { min: 1, max: 20 },
} as const;

export const POMODORO_STORAGE_KEY = 'pomodoro-timer-state';
export const POMODORO_STORAGE_VERSION = 1;

export type TransitionSound = 'focusEnd' | 'restEnd' | 'sessionComplete' | 'sessionStart';

export const SOUND_URLS: Record<TransitionSound, string> = {
  focusEnd: '/sounds/ui_liquid_rest.mp3',
  restEnd: '/sounds/ui_liquid_focus.mp3',
  sessionComplete: '/sounds/ui_liquid_session_complete.mp3',
  sessionStart: '/sounds/ui_liquid_focus.mp3',
};
