import { useMemo, useState } from 'react';
import { Anchor, ChevronDown, ChevronRight, ChevronUp, Clock, Fish, Lock, Map as MapIcon, MapPin, Navigation, Pickaxe, Target, Unlock } from 'lucide-react';
import type { CopyChannel, FishingDataset, FishingSpotRecord, FishRecord, GatheringItemRecord, GatheringJob, MapModalRequest } from '../types';
import { formatDuration, getNodeWindowState } from '../utils/eorzeaTime';
import { getRegionForSpot } from '../data/fishingRegions';
import { buildZoneMapRequest } from '../utils/mapRequests';
import { ItemRow } from './ItemRow';
import { FishRow } from './FishRow';
import { summarizeSpotPreparation } from './FishingView';

interface ZoneSweepViewProps {
  items: GatheringItemRecord[];
  filteredFishes: FishRecord[];
  fishingDataset: FishingDataset;
  spotById: Map<number, FishingSpotRecord>;
  jobFilter: 'ALL' | GatheringJob;
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  copyChannel?: CopyChannel;
  onToggleItem: (id: number) => void;
  onBulkSetItems: (ids: number[], checked: boolean) => void;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
}

const EXP_LABELS: Record<number, string> = {
  2: '2.0 新生艾奧傑亞',
  3: '3.0 蒼天伊修加爾德',
  4: '4.0 紅蓮解放者',
  5: '5.0 漆黑反叛者',
  6: '6.0 曉月之終途',
  7: '7.0 黃金遺產 (至 7.3)',
};

interface ItemTimeInfo {
  score: number;
  isActive: boolean;
  seconds: number;
}

function getItemTimeInfo(item: GatheringItemRecord, mapId: number, ts: number): ItemTimeInfo | null {
  let best: ItemTimeInfo | null = null;
  for (const n of item.nodes) {
    if (n.mapId !== mapId || n.spawns.length === 0) continue;
    const win = getNodeWindowState(n.spawns, n.duration, ts);
    const candidate: ItemTimeInfo = win.isActive
      ? { score: -100000 + (win.remainingRealSeconds ?? 0), isActive: true, seconds: win.remainingRealSeconds ?? 0 }
      : { score: win.secondsUntilNext, isActive: false, seconds: win.secondsUntilNext };
    if (!best || candidate.score < best.score) best = candidate;
  }
  return best;
}

function getFishTimeInfo(fish: FishRecord, spotId: number, ts: number): ItemTimeInfo | null {
  let best: ItemTimeInfo | null = null;
  for (const s of fish.sources) {
    if (s.spotId !== spotId || s.spawn === undefined || !s.durationHours) continue;
    const win = getNodeWindowState([s.spawn], s.durationHours * 60, ts);
    const candidate: ItemTimeInfo = win.isActive
      ? { score: -100000 + (win.remainingRealSeconds ?? 0), isActive: true, seconds: win.remainingRealSeconds ?? 0 }
      : { score: win.secondsUntilNext, isActive: false, seconds: win.secondsUntilNext };
    if (!best || candidate.score < best.score) best = candidate;
  }
  return best;
}

interface SpotSweepEntry {
  spot: FishingSpotRecord;
  fishes: FishRecord[];
  uncheckedCount: number;
  prep: { kind: 'bait' | 'shadow'; text: string } | null;
  bestTime: ItemTimeInfo | null;
}

interface ZoneBucket {
  mapId: number;
  zoneId: number;
  zoneNameTw: string;
  regionName: string | null;
  expansion: number;
  items: GatheringItemRecord[];
  spots: SpotSweepEntry[];
  uncheckedGatherCount: number;
  uncheckedFishCount: number;
  uncheckedCount: number;
  aetherytes: string[];
  bestTime: ItemTimeInfo | null;
}

export function ZoneSweepView({
  items,
  filteredFishes,
  fishingDataset,
  spotById,
  jobFilter,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  sharedItemCredit,
  copyChannel = '/e',
  onToggleItem,
  onBulkSetItems,
  onSetSharedItemCredit,
  onCopyText,
  onOpenMap,
}: ZoneSweepViewProps) {
  const [sortMode, setSortMode] = useState<'expansion' | 'unchecked' | 'time'>('unchecked');
  const [includeFishInAll, setIncludeFishInAll] = useState(true);
  const [includeOcean, setIncludeOcean] = useState(true);
  const [sortLocked, setSortLocked] = useState(false);
  const [lockedMapOrder, setLockedMapOrder] = useState<number[]>([]);
  const [lockedItemOrder, setLockedItemOrder] = useState<Record<number, number[]>>({});
  const [lockedSpotOrder, setLockedSpotOrder] = useState<Record<number, number[]>>({});
  const [lockedFishBySpot, setLockedFishBySpot] = useState<Record<number, number[]>>({});
  const [collapsedZones, setCollapsedZones] = useState<Set<number>>(new Set());
  const [expandedFishMaps, setExpandedFishMaps] = useState<Set<number>>(new Set());
  const [expandedSpots, setExpandedSpots] = useState<Set<number>>(new Set());
  const [mapLimit, setMapLimit] = useState(30);

  const shouldIncludeFish = jobFilter === 'FSH' || (jobFilter === 'ALL' && includeFishInAll);
  const evalTime = sortMode === 'time' && !sortLocked ? Math.floor(nowMs / 5000) * 5000 : 0;

  const lockedMapRank = useMemo(() => {
    const m = new Map<number, number>();
    lockedMapOrder.forEach((id, i) => m.set(id, i));
    return m;
  }, [lockedMapOrder]);

  const unlockSort = () => {
    setSortLocked(false);
    setLockedMapOrder([]);
    setLockedItemOrder({});
    setLockedSpotOrder({});
    setLockedFishBySpot({});
  };

  const zones = useMemo<ZoneBucket[]>(() => {
    interface RawZone {
      zoneId: number;
      zoneNameTw: string;
      regionName: string | null;
      expansion: number;
      itemMap: Map<number, GatheringItemRecord>;
      spotFishMap: Map<number, { spot: FishingSpotRecord; fishMap: Map<number, FishRecord> }>;
      aethSet: Set<string>;
    }
    const map = new Map<number, RawZone>();

    const ensureZone = (mapId: number, zoneId: number, zoneNameTw: string, expansion: number, regionName: string | null = null): RawZone => {
      if (!map.has(mapId)) {
        map.set(mapId, {
          zoneId,
          zoneNameTw,
          regionName,
          expansion,
          itemMap: new Map(),
          spotFishMap: new Map(),
          aethSet: new Set(),
        });
      }
      const entry = map.get(mapId)!;
      if (!entry.regionName && regionName) entry.regionName = regionName;
      return entry;
    };

    for (const it of items) {
      const seenMapsForItem = new Set<number>();
      for (const n of it.nodes) {
        if (seenMapsForItem.has(n.mapId)) continue;
        seenMapsForItem.add(n.mapId);
        const entry = ensureZone(n.mapId, n.zoneId, n.zoneNameTw, n.mapExpansion || it.expansion);
        entry.itemMap.set(it.id, it);
        if (n.aetheryteTw) entry.aethSet.add(n.aetheryteTw);
      }
    }

    if (shouldIncludeFish) {
      for (const fish of filteredFishes) {
        if (!includeOcean && fish.isOcean) continue;
        const seenSpotIds = new Set<number>();
        for (const sid of fish.spotIds) {
          if (seenSpotIds.has(sid)) continue;
          seenSpotIds.add(sid);
          const sp = spotById.get(sid);
          if (!sp) continue;
          if (!includeOcean && sp.kind === 'ocean') continue;
          const reg = getRegionForSpot(sp);
          const entry = ensureZone(sp.mapId, 0, sp.zoneNameTw, sp.expansion, reg.regionName);
          if (!entry.spotFishMap.has(sp.id)) {
            entry.spotFishMap.set(sp.id, { spot: sp, fishMap: new Map() });
          }
          entry.spotFishMap.get(sp.id)!.fishMap.set(fish.id, fish);
          if (sp.aetheryteTw) entry.aethSet.add(sp.aetheryteTw);
        }
      }
    }

    const useTimeSort = sortMode === 'time' && evalTime > 0;

    const list: ZoneBucket[] = [...map.entries()].map(([mapId, data]) => {
      const itemOrderList = sortLocked ? lockedItemOrder[mapId] : undefined;
      const itemRank = itemOrderList ? new Map(itemOrderList.map((id, i) => [id, i])) : null;

      const rawItems = [...data.itemMap.values()];
      const timeByItemId = useTimeSort
        ? new Map<number, ItemTimeInfo | null>(rawItems.map((it) => [it.id, getItemTimeInfo(it, mapId, evalTime)]))
        : null;

      let bestUncheckedTime: ItemTimeInfo | null = null;
      let bestAnyTime: ItemTimeInfo | null = null;
      const considerTime = (info: ItemTimeInfo | null, isUnchecked: boolean) => {
        if (!info) return;
        if (!bestAnyTime || info.score < bestAnyTime.score) bestAnyTime = info;
        if (isUnchecked && (!bestUncheckedTime || info.score < bestUncheckedTime.score)) {
          bestUncheckedTime = info;
        }
      };

      if (timeByItemId) {
        for (const it of rawItems) {
          considerTime(timeByItemId.get(it.id) ?? null, !checkedSet.has(it.id));
        }
      }

      const zItems = rawItems.sort((a, b) => {
        if (itemRank) {
          const ra = itemRank.get(a.id);
          const rb = itemRank.get(b.id);
          if (ra !== undefined && rb !== undefined) return ra - rb;
          if (ra !== undefined) return -1;
          if (rb !== undefined) return 1;
        }
        const aC = checkedSet.has(a.id) ? 1 : 0;
        const bC = checkedSet.has(b.id) ? 1 : 0;
        if (aC !== bC) return aC - bC;
        if (timeByItemId) {
          const ta = timeByItemId.get(a.id)?.score ?? Infinity;
          const tb = timeByItemId.get(b.id)?.score ?? Infinity;
          if (ta !== tb) return ta - tb;
        }
        if (a.tier !== b.tier) return a.tier - b.tier;
        return a.level - b.level;
      });

      const spotOrderList = sortLocked ? lockedSpotOrder[mapId] : undefined;
      const spotRank = spotOrderList ? new Map(spotOrderList.map((id, i) => [id, i])) : null;
      const uncheckedFishIdSet = new Set<number>();

      const zSpots: SpotSweepEntry[] = [...data.spotFishMap.values()]
        .map(({ spot, fishMap }) => {
          const fOrderList = sortLocked ? lockedFishBySpot[spot.id] : undefined;
          const fRank = fOrderList ? new Map(fOrderList.map((id, i) => [id, i])) : null;
          const rawFishes = [...fishMap.values()];
          const timeByFishId = useTimeSort
            ? new Map<number, ItemTimeInfo | null>(rawFishes.map((f) => [f.id, getFishTimeInfo(f, spot.id, evalTime)]))
            : null;

          let spotBestUnchecked: ItemTimeInfo | null = null;
          let spotBestAny: ItemTimeInfo | null = null;
          for (const f of rawFishes) {
            const isU = !checkedSet.has(f.id);
            if (isU) uncheckedFishIdSet.add(f.id);
            if (timeByFishId) {
              const info = timeByFishId.get(f.id) ?? null;
              considerTime(info, isU);
              if (info) {
                if (!spotBestAny || info.score < spotBestAny.score) spotBestAny = info;
                if (isU && (!spotBestUnchecked || info.score < spotBestUnchecked.score)) {
                  spotBestUnchecked = info;
                }
              }
            }
          }

          const sortedFishes = rawFishes.sort((a, b) => {
            if (fRank) {
              const ra = fRank.get(a.id);
              const rb = fRank.get(b.id);
              if (ra !== undefined && rb !== undefined) return ra - rb;
              if (ra !== undefined) return -1;
              if (rb !== undefined) return 1;
            }
            const aC = checkedSet.has(a.id) ? 1 : 0;
            const bC = checkedSet.has(b.id) ? 1 : 0;
            if (aC !== bC) return aC - bC;
            if (timeByFishId) {
              const ta = timeByFishId.get(a.id)?.score ?? Infinity;
              const tb = timeByFishId.get(b.id)?.score ?? Infinity;
              if (ta !== tb) return ta - tb;
            }
            if (a.tier !== b.tier) return a.tier - b.tier;
            return a.level - b.level;
          });

          const uncheckedFishes = sortedFishes.filter((f) => !checkedSet.has(f.id));
          const prep = summarizeSpotPreparation(
            spot,
            uncheckedFishes.length > 0 ? uncheckedFishes : sortedFishes,
            fishingDataset
          );

          return {
            spot,
            fishes: sortedFishes,
            uncheckedCount: uncheckedFishes.length,
            prep,
            bestTime: spotBestUnchecked ?? spotBestAny,
          };
        })
        .sort((a, b) => {
          if (spotRank) {
            const ra = spotRank.get(a.spot.id);
            const rb = spotRank.get(b.spot.id);
            if (ra !== undefined && rb !== undefined) return ra - rb;
            if (ra !== undefined) return -1;
            if (rb !== undefined) return 1;
          }
          if (useTimeSort) {
            const ta = a.bestTime?.score ?? Infinity;
            const tb = b.bestTime?.score ?? Infinity;
            if (ta !== tb) return ta - tb;
          }
          if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
          if (a.spot.level !== b.spot.level) return a.spot.level - b.spot.level;
          return a.spot.id - b.spot.id;
        });

      const uncheckedGatherCount = zItems.filter((i) => !checkedSet.has(i.id)).length;
      const uncheckedFishCount = uncheckedFishIdSet.size;

      return {
        mapId,
        zoneId: data.zoneId,
        zoneNameTw: data.zoneNameTw,
        regionName: data.regionName,
        expansion: data.expansion,
        items: zItems,
        spots: zSpots,
        uncheckedGatherCount,
        uncheckedFishCount,
        uncheckedCount: uncheckedGatherCount + uncheckedFishCount,
        aetherytes: [...data.aethSet],
        bestTime: bestUncheckedTime ?? bestAnyTime,
      };
    });

    list.sort((a, b) => {
      if (sortLocked) {
        const ra = lockedMapRank.get(a.mapId);
        const rb = lockedMapRank.get(b.mapId);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
      }
      if (sortMode === 'time') {
        const ta = a.bestTime?.score ?? Infinity;
        const tb = b.bestTime?.score ?? Infinity;
        if (ta !== tb) return ta - tb;
        if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
        if (a.expansion !== b.expansion) return a.expansion - b.expansion;
        return a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant');
      }
      if (sortMode === 'unchecked') {
        if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
        if (a.expansion !== b.expansion) return a.expansion - b.expansion;
        return a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant');
      }
      if (a.expansion !== b.expansion) return a.expansion - b.expansion;
      if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
      return a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant');
    });

    return list;
  }, [
    items,
    filteredFishes,
    shouldIncludeFish,
    includeOcean,
    fishingDataset,
    spotById,
    checkedSet,
    sortMode,
    sortLocked,
    lockedMapRank,
    lockedItemOrder,
    lockedSpotOrder,
    lockedFishBySpot,
    evalTime,
  ]);

  const handleToggleLock = () => {
    if (!sortLocked) {
      setLockedMapOrder(zones.map((z) => z.mapId));
      const itemSnap: Record<number, number[]> = {};
      const spotSnap: Record<number, number[]> = {};
      const fishSnap: Record<number, number[]> = {};
      for (const z of zones) {
        itemSnap[z.mapId] = z.items.map((i) => i.id);
        spotSnap[z.mapId] = z.spots.map((s) => s.spot.id);
        for (const s of z.spots) fishSnap[s.spot.id] = s.fishes.map((f) => f.id);
      }
      setLockedItemOrder(itemSnap);
      setLockedSpotOrder(spotSnap);
      setLockedFishBySpot(fishSnap);
      setSortLocked(true);
    } else {
      unlockSort();
    }
  };

  const handleSelectSortMode = (mode: 'expansion' | 'unchecked' | 'time') => {
    setSortMode(mode);
    unlockSort();
  };

  const toggleCollapse = (mapId: number) => {
    setCollapsedZones((prev) => {
      const next = new Set(prev);
      if (next.has(mapId)) next.delete(mapId);
      else next.add(mapId);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            共 <strong style={{ color: 'var(--text-primary)' }}>{zones.length}</strong> 張地圖・
            {jobFilter === 'FSH'
              ? '按地圖集中掃魚與刺魚點，備好魚餌一次清圖！'
              : shouldIncludeFish
                ? '同圖合併顯示採掘／園藝／釣魚點，飛一轉一齊清！'
                : '合併顯示採掘＋園藝點，飛一轉清晒成張圖最省傳送費！'}
          </p>
          {jobFilter === 'ALL' && (
            <label
              className="ff-check-label ff-check-label-text rounded-md border px-2 py-0.5 text-xs font-medium"
              style={{
                minBlockSize: '30px',
                borderColor: includeFishInAll ? 'rgba(56, 189, 248, 0.45)' : 'var(--border-subtle)',
                backgroundColor: includeFishInAll ? 'var(--accent-sky-dim)' : 'var(--bg-surface)',
                color: includeFishInAll ? 'var(--accent-sky)' : 'var(--text-muted)',
              }}
            >
              <input
                type="checkbox"
                className="ff-checkbox ff-checkbox--sky"
                style={{ inlineSize: '0.95rem', height: '0.95rem' }}
                checked={includeFishInAll}
                onChange={(e) => {
                  unlockSort();
                  setIncludeFishInAll(e.target.checked);
                }}
              />
              <span>三職同圖合併（含釣魚）</span>
            </label>
          )}
          {shouldIncludeFish && (
            <label
              className="ff-check-label ff-check-label-text rounded-md border px-2 py-0.5 text-xs font-medium"
              style={{
                minBlockSize: '30px',
                borderColor: includeOcean ? 'rgba(96, 165, 250, 0.45)' : 'var(--border-subtle)',
                backgroundColor: includeOcean ? 'var(--accent-blue-dim)' : 'var(--bg-surface)',
                color: includeOcean ? 'var(--accent-blue)' : 'var(--text-muted)',
              }}
            >
              <input
                type="checkbox"
                className="ff-checkbox ff-checkbox--sky"
                style={{ inlineSize: '0.95rem', height: '0.95rem' }}
                checked={includeOcean}
                onChange={(e) => {
                  unlockSort();
                  setIncludeOcean(e.target.checked);
                }}
              />
              <span>含出海垂釣</span>
            </label>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex overflow-hidden rounded-md border text-xs"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
          >
            <button
              type="button"
              onClick={() => handleSelectSortMode('unchecked')}
              className="cursor-pointer px-2.5 py-1.5 font-medium"
              style={{
                backgroundColor: sortMode === 'unchecked' ? 'var(--accent-gold-dim)' : 'transparent',
                color: sortMode === 'unchecked' ? 'var(--accent-gold)' : 'var(--text-secondary)',
              }}
            >
              未完成最多優先
            </button>
            <button
              type="button"
              onClick={() => handleSelectSortMode('expansion')}
              className="cursor-pointer px-2.5 py-1.5 font-medium"
              style={{
                backgroundColor: sortMode === 'expansion' ? 'var(--accent-gold-dim)' : 'transparent',
                color: sortMode === 'expansion' ? 'var(--accent-gold)' : 'var(--text-secondary)',
              }}
            >
              按資料片排序
            </button>
            <button
              type="button"
              onClick={() => handleSelectSortMode('time')}
              className="cursor-pointer px-2.5 py-1.5 font-medium"
              style={{
                backgroundColor: sortMode === 'time' ? 'var(--accent-gold-dim)' : 'transparent',
                color: sortMode === 'time' ? 'var(--accent-gold)' : 'var(--text-secondary)',
              }}
            >
              按時間排序
            </button>
          </div>
          <button
            type="button"
            aria-pressed={sortLocked}
            onClick={handleToggleLock}
            className={`btn-surface text-xs ${sortLocked ? 'btn-gold' : ''}`}
            title={sortLocked ? '解除排序鎖定，勾選後恢復自動重排' : '鎖定目前地圖、項目與釣場順序，避免勾選時跳位'}
          >
            {sortLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            <span>{sortLocked ? '已鎖定排序' : '鎖定排序'}</span>
          </button>
          <button
            type="button"
            className="btn-surface text-xs"
            onClick={() =>
              setCollapsedZones(
                collapsedZones.size === zones.length ? new Set() : new Set(zones.map((z) => z.mapId))
              )
            }
          >
            {collapsedZones.size === zones.length ? '全部展開' : '全部收合'}
          </button>
        </div>
      </div>

      {zones.length === 0 ? (
        <div className="ff-card py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
          沒有符合篩選條件的地圖項目。
        </div>
      ) : (
        <div className="space-y-3">
          {zones.slice(0, mapLimit).map((z) => {
            const collapsed = collapsedZones.has(z.mapId);
            const allDone = z.uncheckedCount === 0;
            const gatherAllDone = z.uncheckedGatherCount === 0;
            const fishAllDone = z.uncheckedFishCount === 0;
            const zoneItemIds = z.items.map((i) => i.id);
            const isMixed = z.items.length > 0 && z.spots.length > 0;
            const fishSectionOpen = !isMixed || expandedFishMaps.has(z.mapId);

            return (
              <section key={z.mapId} className="ff-card deferred-row overflow-hidden">
                <div
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <button
                    type="button"
                    onClick={() => toggleCollapse(z.mapId)}
                    className="flex flex-1 cursor-pointer flex-wrap items-center gap-2 text-left"
                    aria-expanded={!collapsed}
                  >
                    <MapPin
                      className="h-4 w-4 shrink-0"
                      style={{
                        color: allDone
                          ? 'var(--accent-emerald)'
                          : z.items.length === 0
                            ? 'var(--accent-sky)'
                            : 'var(--accent-blue)',
                      }}
                    />
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {z.zoneNameTw}
                    </span>
                    {z.regionName && (
                      <span className="ff-badge" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--accent-gold)' }}>
                        {z.regionName}
                      </span>
                    )}
                    <span className="ff-badge" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                      {EXP_LABELS[z.expansion] ?? `${z.expansion}.0`}
                    </span>
                    {z.items.length > 0 && (
                      <span
                        className="ff-badge tabular-nums"
                        style={{
                          backgroundColor: gatherAllDone ? 'var(--accent-emerald-dim)' : 'var(--accent-gold-dim)',
                          color: gatherAllDone ? 'var(--accent-emerald)' : 'var(--accent-gold)',
                        }}
                      >
                        {gatherAllDone ? '✓ 礦草全清' : `未採礦草 ${z.uncheckedGatherCount} / ${z.items.length}`}
                      </span>
                    )}
                    {z.spots.length > 0 && (
                      <span
                        className="ff-badge tabular-nums"
                        style={{
                          backgroundColor: fishAllDone ? 'var(--accent-emerald-dim)' : 'var(--accent-sky-dim)',
                          color: fishAllDone ? 'var(--accent-emerald)' : 'var(--accent-sky)',
                        }}
                      >
                        {fishAllDone
                          ? `✓ 魚類全清 (${z.spots.length} 釣場)`
                          : `未釣魚類 ${z.uncheckedFishCount} 種（${z.spots.length} 釣場）`}
                      </span>
                    )}
                    {sortMode === 'time' && !sortLocked && z.bestTime && (
                      <span
                        className="ff-badge tabular-nums"
                        style={{
                          backgroundColor: z.bestTime.isActive ? 'var(--accent-rose-dim)' : 'var(--accent-blue-dim)',
                          color: z.bestTime.isActive ? 'var(--accent-rose)' : 'var(--accent-blue)',
                        }}
                      >
                        <Clock className="h-3 w-3" />
                        {z.bestTime.isActive
                          ? `進行中 剩 ${formatDuration(z.bestTime.seconds)}`
                          : `${formatDuration(z.bestTime.seconds)} 後刷新`}
                      </span>
                    )}
                    {z.aetherytes.length > 0 && (
                      <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <Navigation className="h-3 w-3" />
                        {z.aetherytes.slice(0, 3).join('・')}
                      </span>
                    )}
                    {collapsed ? <ChevronDown className="ml-auto h-4 w-4" /> : <ChevronUp className="ml-auto h-4 w-4" />}
                  </button>
                  {onOpenMap && z.mapId > 0 && (
                    <button
                      type="button"
                      className="btn-surface shrink-0 px-2.5 py-1 text-xs"
                      onClick={(e) => {
                        e.stopPropagation();
                        onOpenMap(buildZoneMapRequest(z.zoneNameTw, z.mapId, z.items, z.spots, fishingDataset, copyChannel, jobFilter));
                      }}
                      title="在地圖上總覽本圖所有礦草與釣場標記"
                    >
                      <MapIcon className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                      <span>查看地圖</span>
                    </button>
                  )}
                </div>

                {!collapsed && (
                  <div className="space-y-3 p-3">
                    {/* Gathering items section */}
                    {z.items.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                          <span className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent-gold)' }}>
                            <Pickaxe className="h-3.5 w-3.5" />
                            本圖礦草採集點（未採 {z.uncheckedGatherCount} / {z.items.length}）
                          </span>
                          {!gatherAllDone && (
                            <button
                              type="button"
                              className="btn-surface px-2.5 py-1 text-xs"
                              onClick={() => onBulkSetItems(zoneItemIds, true)}
                            >
                              本圖礦草全標已採
                            </button>
                          )}
                        </div>
                        {z.items.map((item) => (
                          <ItemRow
                            key={`${z.mapId}-${item.id}`}
                            item={item}
                            checked={checkedSet.has(item.id)}
                            ownedFolkloreIds={ownedFolkloreIds}
                            sharedCredit={sharedItemCredit?.[String(item.id)] ?? null}
                            onSetSharedCredit={onSetSharedItemCredit}
                            copyChannel={copyChannel}
                            onToggle={onToggleItem}
                            onCopyText={onCopyText}
                            onOpenMap={onOpenMap}
                            preferredZoneId={z.zoneId}
                          />
                        ))}
                      </div>
                    )}

                    {/* Fishing spots section */}
                    {z.spots.length > 0 && (
                      <div
                        className={`space-y-2 ${isMixed ? 'border-t pt-3' : ''}`}
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {isMixed && (
                          <button
                            type="button"
                            aria-expanded={fishSectionOpen}
                            onClick={() =>
                              setExpandedFishMaps((prev) => {
                                const next = new Set(prev);
                                if (next.has(z.mapId)) next.delete(z.mapId);
                                else next.add(z.mapId);
                                return next;
                              })
                            }
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-bold transition-colors hover:bg-[var(--bg-hover)]"
                            style={{
                              borderColor: fishSectionOpen ? 'rgba(56, 189, 248, 0.4)' : 'var(--border-subtle)',
                              backgroundColor: fishSectionOpen ? 'var(--accent-sky-dim)' : 'var(--bg-canvas)',
                              color: 'var(--accent-sky)',
                            }}
                          >
                            <span className="flex items-center gap-1.5">
                              {fishSectionOpen ? (
                                <ChevronDown className="h-4 w-4 shrink-0" />
                              ) : (
                                <ChevronRight className="h-4 w-4 shrink-0" />
                              )}
                              <Fish className="h-3.5 w-3.5 shrink-0" />
                              本圖釣魚／刺魚釣場（未釣 {z.uncheckedFishCount} 種・{z.spots.length} 個釣場）
                            </span>
                            <span className="font-normal opacity-85">
                              {fishSectionOpen ? '點擊收合' : '點擊展開'}
                            </span>
                          </button>
                        )}

                        {fishSectionOpen && (
                          <div className="space-y-2">
                            {z.spots.map((entry) => {
                              const spId = entry.spot.id;
                              const spotOpen = expandedSpots.has(spId);
                              const spotDone = entry.uncheckedCount === 0;
                              const spotFishIds = entry.fishes.map((f) => f.id);
                              return (
                                <div
                                  key={spId}
                                  className="overflow-hidden rounded-lg border"
                                  style={{
                                    borderColor: spotDone ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-subtle)',
                                    backgroundColor: 'var(--bg-canvas)',
                                  }}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
                                    <button
                                      type="button"
                                      aria-expanded={spotOpen}
                                      onClick={() =>
                                        setExpandedSpots((prev) => {
                                          const next = new Set(prev);
                                          if (next.has(spId)) next.delete(spId);
                                          else next.add(spId);
                                          return next;
                                        })
                                      }
                                      className="flex min-w-0 flex-1 cursor-pointer flex-wrap items-center gap-2 text-left transition-colors hover:opacity-90"
                                    >
                                      {spotOpen ? (
                                        <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-sky)' }} />
                                      ) : (
                                        <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                                      )}
                                      {entry.spot.kind === 'spear' && (
                                        <Target className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sky)' }} />
                                      )}
                                      {entry.spot.kind === 'ocean' && (
                                        <Anchor className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-blue)' }} />
                                      )}
                                      <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                                        {entry.spot.nameTw}
                                      </span>
                                      <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                        ({entry.spot.x}, {entry.spot.y}) Lv.{entry.spot.level}
                                      </span>
                                      <span
                                        className="ff-badge tabular-nums"
                                        style={{
                                          backgroundColor: spotDone ? 'var(--accent-emerald-dim)' : 'var(--accent-sky-dim)',
                                          color: spotDone ? 'var(--accent-emerald)' : 'var(--accent-sky)',
                                        }}
                                      >
                                        {spotDone ? '✓ 此點已清' : `未釣 ${entry.uncheckedCount} / ${entry.fishes.length}`}
                                      </span>
                                      {entry.prep && (
                                        <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                          {entry.prep.kind === 'bait' ? '常用餌：' : '魚影：'}
                                          {entry.prep.text}
                                        </span>
                                      )}
                                    </button>
                                    {!spotDone && (
                                      <button
                                        type="button"
                                        className="btn-surface shrink-0 px-2 py-1 text-[11px]"
                                        onClick={() => onBulkSetItems(spotFishIds, true)}
                                      >
                                        本釣場全標已釣
                                      </button>
                                    )}
                                  </div>

                                  {spotOpen && (
                                    <div className="space-y-2 border-t p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                                      {entry.fishes.map((fish) => (
                                        <FishRow
                                          key={`${spId}-${fish.id}`}
                                          fish={fish}
                                          dataset={fishingDataset}
                                          spotById={spotById}
                                          nowMs={nowMs}
                                          checked={checkedSet.has(fish.id)}
                                          ownedFolkloreIds={ownedFolkloreIds}
                                          copyChannel={copyChannel}
                                          onToggle={onToggleItem}
                                          onCopyText={onCopyText}
                                          onOpenMap={onOpenMap}
                                          preferredSpotId={spId}
                                        />
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}

          {zones.length > mapLimit && (
            <button
              type="button"
              className="btn-surface mx-auto flex"
              onClick={() => setMapLimit((n) => n + 30)}
            >
              顯示更多地圖（剩餘 {zones.length - mapLimit} 張）
            </button>
          )}
        </div>
      )}
    </div>
  );
}
