export const EORZEA_MULTIPLIER = 3600 / 175;
const MINUTES_PER_DAY = 24 * 60;
const REAL_SECONDS_PER_ET_MINUTE = 175 / 60;
const REAL_SECONDS_PER_ET_DAY = 175 * 24;

export interface EorzeaTime {
  hour: number;
  minute: number;
  second: number;
  totalMinutes: number;
  formatted: string;
  nextHourRealSeconds: number;
}

export interface NodeWindowState {
  isActive: boolean;
  activeSpawnHour?: number;
  remainingRealSeconds?: number;
  nextSpawnHour: number;
  secondsUntilNext: number;
  nextLocalTime: Date;
  progressPct: number;
}

export function getEorzeaTime(nowMs: number = Date.now()): EorzeaTime {
  const etSecondsTotal = (nowMs / 1000) * EORZEA_MULTIPLIER;
  const daySeconds = ((etSecondsTotal % 86400) + 86400) % 86400;
  const hour = Math.floor(daySeconds / 3600);
  const minute = Math.floor((daySeconds % 3600) / 60);
  const second = Math.floor(daySeconds % 60);
  const totalMinutes = daySeconds / 60;
  const remainingEtSecInHour = 3600 - (daySeconds % 3600);
  const nextHourRealSeconds = remainingEtSecInHour / EORZEA_MULTIPLIER;

  return {
    hour,
    minute,
    second,
    totalMinutes,
    formatted: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
    nextHourRealSeconds,
  };
}

/**
 * Evaluates active/upcoming window status for a timed gathering node.
 * Correctly handles midnight wrap-around (e.g., spawn=22, duration=240 -> 22:00..02:00).
 */
export function getNodeWindowState(
  spawns: number[],
  durationEtMinutes: number,
  nowMs: number = Date.now()
): NodeWindowState {
  const validSpawns = [...new Set(spawns.filter((h) => Number.isFinite(h) && h >= 0 && h < 24))].sort((a, b) => a - b);
  const duration = Math.max(durationEtMinutes || 120, 1);

  if (validSpawns.length === 0) {
    return {
      isActive: false,
      nextSpawnHour: 0,
      secondsUntilNext: Infinity,
      nextLocalTime: new Date(nowMs),
      progressPct: 0,
    };
  }

  const et = getEorzeaTime(nowMs);
  const nowEtMin = et.totalMinutes;

  // Check if currently inside any spawn window (handling wrap-around modulo 1440)
  for (const spawnHour of validSpawns) {
    const startMin = spawnHour * 60;
    const elapsed = ((nowEtMin - startMin) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (elapsed < duration) {
      const remainingEtMin = duration - elapsed;
      const remainingRealSeconds = remainingEtMin * REAL_SECONDS_PER_ET_MINUTE;
      const progressPct = Math.min(100, Math.max(0, (elapsed / duration) * 100));

      // Also calculate the next upcoming spawn after the current one ends
      let minWait = Infinity;
      let nextSpawnHour = spawnHour;
      for (const candidate of validSpawns) {
        const diff = ((candidate * 60 - nowEtMin) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
        const waitEtMin = diff === 0 ? MINUTES_PER_DAY : diff;
        if (waitEtMin < minWait) {
          minWait = waitEtMin;
          nextSpawnHour = candidate;
        }
      }
      const secondsUntilNext = minWait * REAL_SECONDS_PER_ET_MINUTE;
      return {
        isActive: true,
        activeSpawnHour: spawnHour,
        remainingRealSeconds,
        nextSpawnHour,
        secondsUntilNext,
        nextLocalTime: new Date(nowMs + secondsUntilNext * 1000),
        progressPct,
      };
    }
  }

  // Otherwise find nearest upcoming spawn
  let minWaitEtMin = MINUTES_PER_DAY;
  let nextSpawnHour = validSpawns[0];
  for (const spawnHour of validSpawns) {
    const waitEtMin = ((spawnHour * 60 - nowEtMin) % MINUTES_PER_DAY + MINUTES_PER_DAY) % MINUTES_PER_DAY;
    if (waitEtMin < minWaitEtMin) {
      minWaitEtMin = waitEtMin;
      nextSpawnHour = spawnHour;
    }
  }

  const secondsUntilNext = minWaitEtMin * REAL_SECONDS_PER_ET_MINUTE;
  const maxCycle = REAL_SECONDS_PER_ET_DAY / Math.max(validSpawns.length, 1);
  const progressPct = Math.min(100, Math.max(0, ((maxCycle - secondsUntilNext) / maxCycle) * 100));

  return {
    isActive: false,
    nextSpawnHour,
    secondsUntilNext,
    nextLocalTime: new Date(nowMs + secondsUntilNext * 1000),
    progressPct,
  };
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '--';
  const total = Math.ceil(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m > 0) return `${m}m ${String(s).padStart(2, '0')}s`;
  return `${s}s`;
}

export function formatLocalClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function formatEtWindows(spawns: number[], durationEtMinutes: number): string {
  if (!spawns || spawns.length === 0) return '';
  const durationHours = Math.max(durationEtMinutes || 120, 60) / 60;
  const parts = spawns.map((h) => {
    const endH = (h + durationHours) % 24;
    const startStr = `${String(h).padStart(2, '0')}:00`;
    const endWhole = Math.floor(endH);
    const endMin = Math.round((endH - endWhole) * 60);
    const endStr = `${String(endWhole).padStart(2, '0')}:${String(endMin).padStart(2, '0')}`;
    return `${startStr}–${endStr}`;
  });
  return `ET ${parts.join(' / ')}`;
}
