// Pure Pomodoro session logic — no timers, no React. The screen owns the
// timestamp-based ticking (endAt - Date.now()); this module only knows the
// rules: how long each phase is and what comes next.

export type SessionKind = 'focus' | 'short-break' | 'long-break';

export interface PomodoroConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  /** How many focus sessions complete a full cycle before a long break. */
  sessionsUntilLongBreak: number;
}

export const DEFAULT_POMODORO_CONFIG: PomodoroConfig = {
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  sessionsUntilLongBreak: 4,
};

export function sessionMinutes(kind: SessionKind, config: PomodoroConfig): number {
  switch (kind) {
    case 'focus':
      return config.focusMinutes;
    case 'short-break':
      return config.shortBreakMinutes;
    case 'long-break':
      return config.longBreakMinutes;
  }
}

export function sessionLabel(kind: SessionKind): string {
  switch (kind) {
    case 'focus':
      return 'Focus';
    case 'short-break':
      return 'Short Break';
    case 'long-break':
      return 'Long Break';
  }
}

/**
 * Decide the next phase after the current one ends. `countsAsCompleted` is
 * false for a skipped focus session — it still moves on to a break, but
 * doesn't advance the long-break cycle count (it wasn't actually completed).
 */
export function nextSession(
  currentKind: SessionKind,
  completedFocusCount: number,
  config: PomodoroConfig,
  countsAsCompleted: boolean,
): { kind: SessionKind; completedFocusCount: number } {
  if (currentKind === 'focus') {
    const newCount = countsAsCompleted ? completedFocusCount + 1 : completedFocusCount;
    const triggersLongBreak = countsAsCompleted && newCount % config.sessionsUntilLongBreak === 0;
    return { kind: triggersLongBreak ? 'long-break' : 'short-break', completedFocusCount: newCount };
  }
  // Any break, completed or skipped, always returns to focus.
  return { kind: 'focus', completedFocusCount };
}

/** 1-based position of the upcoming/current focus session within its cycle, for "Session X of N". */
export function sessionPositionInCycle(completedFocusCount: number, config: PomodoroConfig): number {
  return (completedFocusCount % config.sessionsUntilLongBreak) + 1;
}
