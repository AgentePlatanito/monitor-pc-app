import type { PomodoroPhase } from '../types/pomodoro';

const PHASE_COLORS: Record<PomodoroPhase, [string, string]> = {
  idle: ['#4f46e5', '#9333ea'],
  focus: ['#e11d48', '#f59e0b'],
  rest: ['#10b981', '#06b6d4'],
  done: ['#4f46e5', '#9333ea'],
};

export function notificationIconForPhase(phase: PomodoroPhase): string {
  const [from, to] = PHASE_COLORS[phase];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192">
    <defs>
      <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="${from}" />
        <stop offset="100%" stop-color="${to}" />
      </linearGradient>
    </defs>
    <circle cx="96" cy="96" r="88" fill="url(#g)" />
  </svg>`;

  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
