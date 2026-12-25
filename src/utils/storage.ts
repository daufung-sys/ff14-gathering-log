import type { CopyChannel, UserProgressState } from '../types';

export const STORAGE_KEY = 'ff14_gathering_log_tw_v1';

const VALID_CHANNELS = new Set<CopyChannel>(['/e', '/p', '/fc']);

export function createEmptyState(): UserProgressState {
  return {
    checkedIds: [],
    ownedFolkloreIds: [],
    alarmNodeKeys: [],
    soundEnabled: true,
    updatedAt: new Date().toISOString(),
    profileName: '',
    copyChannel: '/e',
    lastBackupAt: null,
    welcomeDismissed: false,
    sharedItemCredit: {},
  };
}

export function validateImportedState(raw: unknown): UserProgressState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (!Array.isArray(obj.checkedIds)) return null;

  const checkedIds = [
    ...new Set(obj.checkedIds.filter((x): x is number => typeof x === 'number' && Number.isFinite(x))),
  ];
  const ownedFolkloreIds = Array.isArray(obj.ownedFolkloreIds)
    ? [...new Set(obj.ownedFolkloreIds.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)))]
    : [];
  const alarmNodeKeys = Array.isArray(obj.alarmNodeKeys)
    ? [...new Set(obj.alarmNodeKeys.filter((x): x is string => typeof x === 'string'))]
    : [];
  const soundEnabled = typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true;
  const updatedAt = typeof obj.updatedAt === 'string' ? obj.updatedAt : new Date().toISOString();
  const profileName = typeof obj.profileName === 'string' ? obj.profileName.slice(0, 32) : '';
  const copyChannel: CopyChannel =
    typeof obj.copyChannel === 'string' && VALID_CHANNELS.has(obj.copyChannel as CopyChannel)
      ? (obj.copyChannel as CopyChannel)
      : '/e';
  const lastBackupAt = typeof obj.lastBackupAt === 'string' ? obj.lastBackupAt : null;
  const welcomeDismissed = typeof obj.welcomeDismissed === 'boolean' ? obj.welcomeDismissed : false;
  const sharedItemCredit: Record<string, 'MIN' | 'BTN'> = {};
  if (obj.sharedItemCredit && typeof obj.sharedItemCredit === 'object' && !Array.isArray(obj.sharedItemCredit)) {
    for (const [k, v] of Object.entries(obj.sharedItemCredit as Record<string, unknown>)) {
      if (v === 'MIN' || v === 'BTN') sharedItemCredit[k] = v;
    }
  }

  return {
    checkedIds,
    ownedFolkloreIds,
    alarmNodeKeys,
    soundEnabled,
    updatedAt,
    profileName,
    copyChannel,
    lastBackupAt,
    welcomeDismissed,
    sharedItemCredit,
  };
}

export function loadProgress(): UserProgressState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed: unknown = JSON.parse(raw);
    return validateImportedState(parsed) ?? createEmptyState();
  } catch {
    return createEmptyState();
  }
}

export function saveProgress(state: UserProgressState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota or storage errors in restricted browsing modes
  }
}
