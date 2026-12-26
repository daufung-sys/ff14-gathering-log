export type GatheringJob = 'MIN' | 'BTN' | 'FSH';

export interface GatheringNodeInfo {
  nodeId: string;
  type: number; // 0: 採掘, 1: 碎石, 2: 採伐, 3: 割草
  zoneId: number;
  zoneNameTw: string;
  subAreaNameTw: string | null;
  mapId: number;
  mapExpansion: number;
  x: number;
  y: number;
  aetheryteTw: string | null;
  spawns: number[]; // ET hours 0-23
  duration: number; // ET minutes
  limited: boolean;
  legendary: boolean;
  ephemeral: boolean;
  folkloreBookId: number | null;
  folkloreBookNameTw: string | null;
  isHiddenOnNode: boolean;
  slot: number | null;
}

export interface GatheringItemRecord {
  id: number;
  nameTw: string;
  nameEn: string;
  nameJa: string;
  icon: string;
  level: number;
  stars: number;
  patch: string;
  expansion: number; // 2..7
  jobs: GatheringJob[];
  isShared: boolean;
  countsForAchievement: boolean;
  isHidden: boolean;
  isTimed: boolean;
  isEphemeral: boolean;
  isFolklore: boolean;
  folkloreBookId: number | null;
  folkloreBookNameTw: string | null;
  isSublime: boolean;
  sublimeBaseNameTw: string | null;
  isCollectable: boolean;
  noInGameCheckmark: boolean;
  tier: 1 | 2 | 3 | 4;
  nodes: GatheringNodeInfo[];
}

export interface NotebookPageRecord {
  id: number;
  subType: number; // 0: 採掘, 1: 碎石, 2: 採伐, 3: 割草
  subTypeLabel: string;
  job: GatheringJob;
  startLevel: number;
  isFolklorePage: boolean;
  folkloreBookId: number | null;
  label: string;
  itemIds: number[];
}

export interface FolkloreBookRecord {
  id: number;
  nameTw: string;
  job: GatheringJob;
  expansion: number;
  itemIds: number[];
}

export interface JobTargetMeta {
  vii: number;
  viii: number;
  labelVII: string;
  labelVIII: string;
  rewardVII: string;
}

export interface GatheringDataset {
  meta: {
    patchRange: string;
    maxPatchVersion: string;
    generatedAt: string;
    targets: Record<'MIN' | 'BTN', JobTargetMeta>;
    counts: {
      totalItems: number;
      minExclusive: number;
      btnExclusive: number;
      shared: number;
      folkloreBooks: number;
      pages: number;
    };
  };
  items: GatheringItemRecord[];
  pages: NotebookPageRecord[];
  folkloreBooks: FolkloreBookRecord[];
}

export type ActiveTab = 'notebook' | 'zones' | 'radar' | 'fastpath';

export interface FishSourceInfo {
  spotId: number;
  baitId?: number;
  tug?: number; // 0: MEDIUM (!!), 1: BIG (!!!), 2: LIGHT (!)
  hookset?: number; // 1: POWERFUL, 2: PRECISION
  spawn?: number; // ET hour 0..23
  durationHours?: number; // ET hours
  weathers?: number[];
  weathersFrom?: number[];
  snagging?: boolean;
  predators?: Array<{ id: number; amount: number }>;
  minGathering?: number;
  shadowSize?: number; // 0: 小, 1: 中, 2: 大
  speed?: number; // 0..5
}

export interface FishRecord {
  id: number;
  nameTw: string;
  nameEn: string;
  nameJa: string;
  icon: string;
  level: number;
  patch: string;
  expansion: number;
  kind: 'rod' | 'spear';
  isOcean: boolean;
  oceanStars: number;
  isTimed: boolean;
  hasWeather: boolean;
  hasPredator: boolean;
  isFolklore: boolean;
  folkloreBookId: number | null;
  folkloreBookNameTw: string | null;
  tier: 1 | 2 | 3 | 4;
  spotIds: number[];
  sources: FishSourceInfo[];
}

export interface FishingSpotRecord {
  id: number;
  kind: 'rod' | 'spear' | 'ocean';
  nameTw: string;
  zoneNameTw: string;
  mapId: number;
  expansion: number;
  x: number;
  y: number;
  aetheryteTw: string | null;
  level: number;
  fishIds: number[];
}

export interface FishingDataset {
  meta: {
    patchRange: string;
    maxPatchVersion: string;
    generatedAt: string;
    targets: JobTargetMeta;
    counts: {
      total: number;
      rod: number;
      spear: number;
      ocean: number;
      spots: number;
      folkloreBooks: number;
    };
  };
  weathers: Record<number, string>;
  baits: Record<number, { nameTw: string; isFish: boolean }>;
  spots: FishingSpotRecord[];
  folkloreBooks: FolkloreBookRecord[];
  fishes: FishRecord[];
}

export type ItemKindFilter = 'NORMAL' | 'HIDDEN' | 'TIMED' | 'FOLKLORE' | 'EPHEMERAL';
export type FishKindFilter = 'rod' | 'spear' | 'ocean';
export type FishCondFilter = 'CONSTANT' | 'TIMED' | 'WEATHER' | 'FOLKLORE';

export interface FilterState {
  search: string;
  job: 'ALL' | GatheringJob;
  status: 'ALL' | 'UNCHECKED' | 'CHECKED';
  expansions: number[];
  kinds: ItemKindFilter[];
  fishKinds: FishKindFilter[];
  fishConds: FishCondFilter[];
  achievementOnly: boolean;
}

export type CopyChannel = '/e' | '/p' | '/fc';

export interface UserProgressState {
  checkedIds: number[];
  ownedFolkloreIds: number[];
  alarmNodeKeys: string[];
  soundEnabled: boolean;
  updatedAt: string;
  profileName?: string;
  copyChannel?: CopyChannel;
  lastBackupAt?: string | null;
  welcomeDismissed?: boolean;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
}

export interface FriendProgress {
  name: string;
  checkedSet: Set<number>;
  rawCode: string;
}

export interface MapAetherytePin {
  id: number;
  nameTw: string;
  x: number;
  y: number;
}

export interface MapMetaRecord {
  id: number;
  nameTw: string;
  path: string;
  sizeFactor: number;
  aetherytes: MapAetherytePin[];
}

export interface MapsDataset {
  generatedAt: string;
  maps: Record<string, MapMetaRecord>;
}

export interface MapPinEntry {
  id: string;
  itemId: number;
  kind: 'MIN' | 'BTN' | 'FSH';
  title: string;
  subtitle?: string;
  x: number;
  y: number;
  isTimed?: boolean;
  copyText: string;
  copyLabel: string;
  highlight?: boolean;
}

export interface MapModalRequest {
  mode: 'single' | 'zone';
  mapId: number;
  title: string;
  subtitle?: string;
  pins: MapPinEntry[];
  altMaps?: Array<{ mapId: number; nameTw: string; pins: MapPinEntry[] }>;
}
