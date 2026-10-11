export type PomodoroPhase = 'idle' | 'focus' | 'rest' | 'done';

export interface PomodoroSettings {
  focusMinutes: number;
  restMinutes: number;
  totalReps: number;
}

export interface PomodoroState {
  phase: PomodoroPhase;
  currentRep: number;
  timeRemainingSeconds: number;
  isRunning: boolean;
}

export type PhaseTransitionEvent = 'focus-end' | 'rest-end' | 'session-complete';

export interface PhaseTransitionContext {
  currentRep: number;
  totalReps: number;
}

export type NotificationPermissionState = 'unsupported' | 'default' | 'granted' | 'denied';

export interface PersistedTimerStateV1 {
  version: 1;
  settings: PomodoroSettings;
  phase: PomodoroPhase;
  currentRep: number;
  timeRemainingSeconds: number;
  isRunning: boolean;
  phaseEndTimestamp: number | null; // epoch ms, only while isRunning
}
