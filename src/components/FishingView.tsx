import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Anchor,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Fish,
  Lock,
  MapPin,
  Navigation,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
  Target,
  Trophy,
  Unlock,
  X,
} from 'lucide-react';
import type { CopyChannel, FishingDataset, FishingSpotRecord, FishRecord, FishSourceInfo } from '../types';
import { formatDuration, formatEtWindows, formatLocalClock, getNodeWindowState } from '../utils/eorzeaTime';
import { getRegionForSpot } from '../data/fishingRegions';
import { FishRow, formatSpotDisplay } from './FishRow';
import { MultiSelectPills } from './FilterBar';

type FishSubMode = 'spots' | 'radar' | 'fastpath';
type SpotKind = 'rod' | 'spear' | 'ocean';
type FishCond = 'CONSTANT' | 'TIMED' | 'WEATHER' | 'FOLKLORE';

interface FishingViewProps {
  dataset: FishingDataset;
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  copyChannel?: CopyChannel;
  friendUncheckedOnlySet?: Set<number> | null;
  onToggleItem: (id: number) => void;
  onBulkSetItems: (ids: number[], checked: boolean) => void;
  onToggleFolkloreBook: (bookId: number) => void;
  onCopyText: (text: string, label: string) => void;
}

const EXP_LABELS: Record<number, string> = {
  2: '2.0 新生',
  3: '3.0 蒼天',
  4: '4.0 紅蓮',
  5: '5.0 漆黑',
  6: '6.0 曉月',
  7: '7.0 黃金',
};

export function FishingView({
  dataset,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  copyChannel = '/e',
  friendUncheckedOnlySet = null,
  onToggleItem,
  onBulkSetItems,
  onToggleFolkloreBook,
  onCopyText,
}: FishingViewProps) {
  const [subMode, setSubMode] = useState<FishSubMode>('spots');
  const [filtersOpen, setFiltersOpen] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilters, setKindFilters] = useState<SpotKind[]>([]);
  const [expFilters, setExpFilters] = useState<number[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'UNCHECKED' | 'CHECKED'>('ALL');
  const [condFilters, setCondFilters] = useState<FishCond[]>([]);

  const activeFilterCount =
    kindFilters.length +
    expFilters.length +
    (subMode === 'spots' ? condFilters.length + (statusFilter !== 'ALL' ? 1 : 0) : 0);

  const toggleVal = <T,>(arr: T[], val: T): T[] =>
    arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val];

  const fishById = useMemo(() => new Map(dataset.fishes.map((f) => [f.id, f])), [dataset.fishes]);
  const spotById = useMemo(() => new Map(dataset.spots.map((s) => [s.id, s])), [dataset.spots]);

  const query = search.trim().toLowerCase();

  const fishMatchesFilters = (f: FishRecord): boolean => {
    if (friendUncheckedOnlySet && (checkedSet.has(f.id) || friendUncheckedOnlySet.has(f.id))) return false;
    if (kindFilters.length > 0) {
      const ok = kindFilters.some((k) => {
        if (k === 'spear') return f.kind === 'spear';
        if (k === 'ocean') return f.isOcean;
        return f.kind === 'rod' && !f.isOcean;
      });
      if (!ok) return false;
    }
    if (expFilters.length > 0 && !expFilters.includes(f.expansion)) return false;
    if (statusFilter === 'CHECKED' && !checkedSet.has(f.id)) return false;
    if (statusFilter === 'UNCHECKED' && checkedSet.has(f.id)) return false;
    if (condFilters.length > 0) {
      const ok = condFilters.some((c) => {
        if (c === 'CONSTANT') return f.tier === 1;
        if (c === 'TIMED') return f.isTimed;
        if (c === 'WEATHER') return f.hasWeather;
        if (c === 'FOLKLORE') return f.isFolklore;
        return false;
      });
      if (!ok) return false;
    }
    if (query) {
      const baitsText = f.sources
        .map((s) => (s.baitId ? dataset.baits[s.baitId]?.nameTw ?? '' : ''))
        .join(' ');
      const spotsText = f.spotIds
        .map((sid) => {
          const sp = spotById.get(sid);
          if (!sp) return '';
          return `${getRegionForSpot(sp).regionName} ${sp.zoneNameTw} ${sp.nameTw} ${sp.aetheryteTw ?? ''}`;
        })
        .join(' ');
      const hay = `${f.nameTw} ${f.nameEn} ${f.nameJa} ${f.folkloreBookNameTw ?? ''} ${baitsText} ${spotsText}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  };

  const fshCount = useMemo(
    () => dataset.fishes.filter((f) => checkedSet.has(f.id)).length,
    [dataset.fishes, checkedSet]
  );

  return (
    <div className="space-y-4">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'spots', label: '釣場對照', icon: <Fish className="h-4 w-4" /> },
              { id: 'radar', label: '限時釣魚雷達', icon: <Clock className="h-4 w-4" /> },
              { id: 'fastpath', label: '快速達標推薦', icon: <Sparkles className="h-4 w-4" /> },
            ] as const
          ).map((m) => {
            const active = subMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setSubMode(m.id)}
                className="btn-surface cursor-pointer font-semibold"
                style={{
                  borderColor: active ? 'var(--accent-sky)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'var(--accent-sky-dim)' : 'var(--bg-surface)',
                  color: active ? 'var(--accent-sky)' : 'var(--text-secondary)',
                }}
              >
                {m.icon}
                {m.label}
              </button>
            );
          })}
        </div>

        <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>
          一般釣魚 {dataset.meta.counts.rod}（含出海垂釣 {dataset.meta.counts.ocean}）＋ 刺魚 {dataset.meta.counts.spear} ＝ 共{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{dataset.meta.counts.total}</strong> 種
        </span>
      </div>

      {/* Filter bar (for spots & radar) */}
      {subMode !== 'fastpath' && (
        <div className="ff-card flex flex-col gap-3 p-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[210px] flex-1">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜尋魚名（繁中/英/日）/ 釣場 / 地圖 / 魚餌..."
                className="w-full rounded-lg border py-2 pr-9 pl-9 text-sm outline-none focus:border-[var(--accent-sky)]"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="清除搜尋"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 hover:bg-[var(--bg-hover)]"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              aria-expanded={filtersOpen}
              onClick={() => setFiltersOpen((v) => !v)}
              className="btn-surface text-xs"
              style={
                activeFilterCount > 0 && !filtersOpen
                  ? { borderColor: 'var(--accent-sky)', color: 'var(--accent-sky)', backgroundColor: 'var(--accent-sky-dim)' }
                  : undefined
              }
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{filtersOpen ? '收合篩選' : '展開篩選'}</span>
              {activeFilterCount > 0 && (
                <span className="tabular-nums font-bold">({activeFilterCount})</span>
              )}
              {filtersOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            </button>
          </div>

          {filtersOpen && (
          <>
          <MultiSelectPills
              label="類型"
              allLabel="全部"
              selected={kindFilters}
              options={[
                { value: 'rod', label: '一般釣魚' },
                { value: 'spear', label: '刺魚' },
                { value: 'ocean', label: '出海垂釣' },
              ]}
              onToggle={(v) => setKindFilters((p) => toggleVal(p, v))}
              onClear={() => setKindFilters([])}
              accent="var(--accent-sky)"
              accentDim="var(--accent-sky-dim)"
            />

          <div className="flex flex-col gap-2 text-xs">
            {subMode === 'spots' && (
              <div className="flex flex-wrap items-center gap-2">
                <span style={{ color: 'var(--text-muted)' }}>狀態</span>
                <div
                  className="inline-flex overflow-hidden rounded-md border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  {(
                    [
                      { value: 'ALL', label: '全部' },
                      { value: 'UNCHECKED', label: '未釣獲' },
                      { value: 'CHECKED', label: '已釣獲' },
                    ] as const
                  ).map((opt) => {
                    const active = statusFilter === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setStatusFilter(opt.value)}
                        className="cursor-pointer px-2.5 py-1 text-xs font-medium transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-sky-dim)' : 'transparent',
                          color: active ? 'var(--accent-sky)' : 'var(--text-secondary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <MultiSelectPills
              label="版本（可複選）"
              allLabel="全版本"
              selected={expFilters}
              options={[2, 3, 4, 5, 6, 7].map((ex) => ({ value: ex, label: EXP_LABELS[ex] }))}
              onToggle={(v) => setExpFilters((p) => toggleVal(p, v))}
              onClear={() => setExpFilters([])}
              accent="var(--accent-sky)"
              accentDim="var(--accent-sky-dim)"
            />

            {subMode === 'spots' && (
              <MultiSelectPills
                label="條件（可複選）"
                allLabel="全部條件"
                selected={condFilters}
                options={[
                  { value: 'CONSTANT', label: '常駐無限制' },
                  { value: 'TIMED', label: '限時' },
                  { value: 'WEATHER', label: '需天氣' },
                  { value: 'FOLKLORE', label: '需傳承錄' },
                ]}
                onToggle={(v) => setCondFilters((p) => toggleVal(p, v))}
                onClear={() => setCondFilters([])}
                accent="var(--accent-sky)"
                accentDim="var(--accent-sky-dim)"
              />
            )}
          </div>
          </>
          )}
        </div>
      )}

      {subMode === 'spots' && (
        <SpotLogSubView
          dataset={dataset}
          fishById={fishById}
          spotById={spotById}
          nowMs={nowMs}
          checkedSet={checkedSet}
          ownedFolkloreIds={ownedFolkloreIds}
          copyChannel={copyChannel}
          query={query}
          kindFilters={kindFilters}
          fishMatchesFilters={fishMatchesFilters}
          onToggleItem={onToggleItem}
          onBulkSetItems={onBulkSetItems}
          onCopyText={onCopyText}
        />
      )}

      {subMode === 'radar' && (
        <FishRadarSubView
          dataset={dataset}
          spotById={spotById}
          nowMs={nowMs}
          checkedSet={checkedSet}
          ownedFolkloreIds={ownedFolkloreIds}
          copyChannel={copyChannel}
          fishMatchesFilters={fishMatchesFilters}
          onToggleItem={onToggleItem}
          onCopyText={onCopyText}
        />
      )}

      {subMode === 'fastpath' && (
        <FishFastPathSubView
          dataset={dataset}
          spotById={spotById}
          nowMs={nowMs}
          fshCount={fshCount}
          checkedSet={checkedSet}
          ownedFolkloreIds={ownedFolkloreIds}
          copyChannel={copyChannel}
          friendUncheckedOnlySet={friendUncheckedOnlySet}
          onToggleItem={onToggleItem}
          onToggleFolkloreBook={onToggleFolkloreBook}
          onCopyText={onCopyText}
        />
      )}
    </div>
  );
}

/* ==================== Sub-view 1: Spot Log ==================== */
function SpotLogSubView({
  dataset,
  fishById,
  spotById,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  copyChannel = '/e',
  query,
  kindFilters,
  fishMatchesFilters,
  onToggleItem,
  onBulkSetItems,
  onCopyText,
}: {
  dataset: FishingDataset;
  fishById: Map<number, FishRecord>;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  copyChannel?: CopyChannel;
  query: string;
  kindFilters: SpotKind[];
  fishMatchesFilters: (f: FishRecord) => boolean;
  onToggleItem: (id: number) => void;
  onBulkSetItems: (ids: number[], checked: boolean) => void;
  onCopyText: (text: string, label: string) => void;
}) {
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [expandedMapIds, setExpandedMapIds] = useState<Set<number>>(new Set());
  const [selectedSpotId, setSelectedSpotId] = useState<number | null>(null);
  const [searchLimit, setSearchLimit] = useState(60);
  const bulkCheckRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSearchLimit(60);
  }, [query]);

  // Global cross-spot search results when typing a query
  const globalMatches = useMemo(() => {
    if (!query) return [];
    return dataset.fishes.filter(fishMatchesFilters);
  }, [dataset.fishes, query, fishMatchesFilters]);

  const filteredSpots = useMemo(() => {
    return dataset.spots.filter((sp) => {
      if (kindFilters.length > 0 && !kindFilters.includes(sp.kind)) return false;
      return sp.fishIds.some((id) => {
        const f = fishById.get(id);
        return f ? fishMatchesFilters(f) : false;
      });
    });
  }, [dataset.spots, kindFilters, fishById, fishMatchesFilters]);

  // Build 2-level hierarchy: 區域 (Region) -> 地點 (Map accordion) -> 釣場 (Spot)
  const regionGroups = useMemo(() => {
    interface MapGroup {
      mapId: number;
      zoneNameTw: string;
      mapOrder: number;
      spots: FishingSpotRecord[];
      uniqueFishIds: number[];
    }
    interface RegionGroup {
      regionId: string;
      regionName: string;
      regionOrder: number;
      maps: MapGroup[];
      uniqueFishIds: number[];
    }

    const regMap = new Map<
      string,
      {
        regionId: string;
        regionName: string;
        regionOrder: number;
        fishIdSet: Set<number>;
        maps: Map<number, { mapId: number; zoneNameTw: string; mapOrder: number; spots: FishingSpotRecord[]; fishIdSet: Set<number> }>;
      }
    >();

    for (const sp of filteredSpots) {
      const reg = getRegionForSpot(sp);
      if (!regMap.has(reg.regionId)) {
        regMap.set(reg.regionId, {
          regionId: reg.regionId,
          regionName: reg.regionName,
          regionOrder: reg.regionOrder,
          fishIdSet: new Set(),
          maps: new Map(),
        });
      }
      const rEntry = regMap.get(reg.regionId)!;
      if (!rEntry.maps.has(sp.mapId)) {
        rEntry.maps.set(sp.mapId, {
          mapId: sp.mapId,
          zoneNameTw: sp.zoneNameTw,
          mapOrder: reg.mapOrder,
          spots: [],
          fishIdSet: new Set(),
        });
      }
      const mEntry = rEntry.maps.get(sp.mapId)!;
      mEntry.spots.push(sp);
      for (const fid of sp.fishIds) {
        rEntry.fishIdSet.add(fid);
        mEntry.fishIdSet.add(fid);
      }
    }

    const out: RegionGroup[] = [...regMap.values()]
      .sort((a, b) => a.regionOrder - b.regionOrder)
      .map((r) => ({
        regionId: r.regionId,
        regionName: r.regionName,
        regionOrder: r.regionOrder,
        uniqueFishIds: [...r.fishIdSet],
        maps: [...r.maps.values()]
          .sort((a, b) => a.mapOrder - b.mapOrder || a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant'))
          .map((m) => ({
            mapId: m.mapId,
            zoneNameTw: m.zoneNameTw,
            mapOrder: m.mapOrder,
            spots: [...m.spots].sort((a, b) => a.level - b.level || a.id - b.id),
            uniqueFishIds: [...m.fishIdSet],
          })),
      }));

    return out;
  }, [filteredSpots]);

  const activeRegion = useMemo(() => {
    if (regionGroups.length === 0) return null;
    return regionGroups.find((r) => r.regionId === selectedRegionId) ?? regionGroups[0];
  }, [regionGroups, selectedRegionId]);

  const activeRegionSpots = useMemo(() => {
    if (!activeRegion) return [];
    return activeRegion.maps.flatMap((m) => m.spots);
  }, [activeRegion]);

  const activeSpot = useMemo(() => {
    if (activeRegionSpots.length === 0) return null;
    return activeRegionSpots.find((s) => s.id === selectedSpotId) ?? activeRegionSpots[0];
  }, [activeRegionSpots, selectedSpotId]);

  // Ensure the map containing the active spot is expanded when switching region/spot
  useEffect(() => {
    if (!activeRegion) return;
    const targetMapId = activeSpot?.mapId ?? activeRegion.maps[0]?.mapId;
    if (targetMapId === undefined) return;
    setExpandedMapIds((prev) => {
      if (activeRegion.maps.some((m) => prev.has(m.mapId))) return prev;
      const next = new Set(prev);
      next.add(targetMapId);
      return next;
    });
  }, [activeRegion, activeSpot?.mapId]);

  const handleSelectRegion = (regionId: string) => {
    setSelectedRegionId(regionId);
    const nextReg = regionGroups.find((r) => r.regionId === regionId);
    if (nextReg && nextReg.maps.length > 0) {
      const firstMap = nextReg.maps[0];
      setExpandedMapIds(new Set([firstMap.mapId]));
      setSelectedSpotId(firstMap.spots[0]?.id ?? null);
    } else {
      setSelectedSpotId(null);
    }
  };

  const toggleMapExpand = (mapId: number) => {
    setExpandedMapIds((prev) => {
      const next = new Set(prev);
      if (next.has(mapId)) next.delete(mapId);
      else next.add(mapId);
      return next;
    });
  };

  const allMapsExpanded = Boolean(activeRegion && activeRegion.maps.every((m) => expandedMapIds.has(m.mapId)));
  const toggleAllMapsInRegion = () => {
    if (!activeRegion) return;
    if (allMapsExpanded) {
      setExpandedMapIds(new Set());
    } else {
      setExpandedMapIds(new Set(activeRegion.maps.map((m) => m.mapId)));
    }
  };

  const spotFish = useMemo(() => {
    if (!activeSpot) return [];
    return activeSpot.fishIds
      .map((id) => fishById.get(id))
      .filter((f): f is FishRecord => Boolean(f && fishMatchesFilters(f)));
  }, [activeSpot, fishById, fishMatchesFilters]);

  const spotAllIds = activeSpot?.fishIds ?? [];
  const checkedOnSpot = spotAllIds.filter((id) => checkedSet.has(id)).length;
  const allChecked = spotAllIds.length > 0 && checkedOnSpot === spotAllIds.length;
  const someChecked = checkedOnSpot > 0 && checkedOnSpot < spotAllIds.length;

  useEffect(() => {
    if (bulkCheckRef.current) bulkCheckRef.current.indeterminate = someChecked;
  }, [someChecked]);

  // When searching, show direct cross-spot results so finding a fish is instant
  if (query) {
    return (
      <section className="ff-card p-3 sm:p-4">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            跨釣場搜尋結果（符合 {globalMatches.length} 種）
          </h2>
        </div>
        {globalMatches.length === 0 ? (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            找不到符合「{query}」的魚類。
          </div>
        ) : (
          <div className="space-y-2">
            {globalMatches.slice(0, searchLimit).map((fish) => (
              <FishRow
                key={fish.id}
                fish={fish}
                dataset={dataset}
                spotById={spotById}
                nowMs={nowMs}
                checked={checkedSet.has(fish.id)}
                ownedFolkloreIds={ownedFolkloreIds}
                copyChannel={copyChannel}
                onToggle={onToggleItem}
                onCopyText={onCopyText}
              />
            ))}
            {globalMatches.length > searchLimit && (
              <button
                type="button"
                className="btn-surface mx-auto mt-2 flex"
                onClick={() => setSearchLimit((n) => n + 60)}
              >
                顯示更多（剩餘 {globalMatches.length - searchLimit} 種）
              </button>
            )}
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[190px_255px_1fr]">
      {/* Column 1: 區域 (Regions) */}
      <aside className="ff-card flex max-h-[260px] flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100vh-140px)]">
        <div
          className="border-b px-3 py-2 text-xs font-bold tracking-wider"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)', backgroundColor: 'var(--bg-elevated)' }}
        >
          區域
        </div>
        <div className="flex-1 space-y-0.5 overflow-y-auto p-2">
          {regionGroups.map((reg) => {
            const done = reg.uniqueFishIds.filter((id) => checkedSet.has(id)).length;
            const total = reg.uniqueFishIds.length;
            const complete = total > 0 && done === total;
            const active = activeRegion?.regionId === reg.regionId;
            return (
              <button
                key={reg.regionId}
                type="button"
                onClick={() => handleSelectRegion(reg.regionId)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors"
                style={{
                  borderColor: active ? 'var(--accent-gold)' : 'transparent',
                  backgroundColor: active ? 'var(--accent-gold-dim)' : 'transparent',
                  color: active ? 'var(--accent-gold)' : 'var(--text-primary)',
                }}
              >
                <span className="truncate font-semibold">{reg.regionName}</span>
                <span
                  className="tabular-nums flex shrink-0 items-center gap-1 text-[11px]"
                  style={{ color: complete ? 'var(--accent-emerald)' : active ? 'var(--accent-gold)' : 'var(--text-muted)' }}
                >
                  {complete && <CheckCircle2 className="h-3 w-3" />}
                  {done}/{total}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Column 2: 地點 (Map Accordions -> Spots) */}
      <aside className="ff-card flex max-h-[340px] flex-col overflow-hidden lg:sticky lg:top-4 lg:max-h-[calc(100vh-140px)]">
        <div
          className="flex items-center justify-between border-b px-3 py-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
        >
          <span className="text-xs font-bold tracking-wider" style={{ color: 'var(--text-muted)' }}>
            地點{activeRegion ? `・${activeRegion.regionName}` : ''}
          </span>
          {activeRegion && activeRegion.maps.length > 1 && (
            <button
              type="button"
              onClick={toggleAllMapsInRegion}
              className="cursor-pointer text-[11px] font-medium hover:underline"
              style={{ color: 'var(--accent-sky)' }}
            >
              {allMapsExpanded ? '全部收合' : '全部展開'}
            </button>
          )}
        </div>
        <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
          {!activeRegion || activeRegion.maps.length === 0 ? (
            <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              沒有符合條件的地點
            </div>
          ) : (
            activeRegion.maps.map((m) => {
              const expanded = expandedMapIds.has(m.mapId);
              const mDone = m.uniqueFishIds.filter((id) => checkedSet.has(id)).length;
              const mTotal = m.uniqueFishIds.length;
              const mComplete = mTotal > 0 && mDone === mTotal;
              return (
                <div
                  key={m.mapId}
                  className="overflow-hidden rounded-lg border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
                >
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => toggleMapExpand(m.mapId)}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 px-2.5 py-2 text-left text-xs font-semibold transition-colors hover:bg-[var(--bg-hover)]"
                    style={{
                      backgroundColor: expanded ? 'var(--bg-elevated)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      {expanded ? (
                        <ChevronDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sky)' }} />
                      ) : (
                        <ChevronRight className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                      )}
                      <span className="truncate">{m.zoneNameTw}</span>
                    </span>
                    <span
                      className="tabular-nums flex shrink-0 items-center gap-1 text-[11px]"
                      style={{ color: mComplete ? 'var(--accent-emerald)' : 'var(--text-muted)' }}
                    >
                      {mComplete && <CheckCircle2 className="h-3 w-3" />}
                      {mDone}/{mTotal}
                    </span>
                  </button>

                  {expanded && (
                    <div className="space-y-0.5 border-t p-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                      {m.spots.map((sp) => {
                        const done = sp.fishIds.filter((id) => checkedSet.has(id)).length;
                        const total = sp.fishIds.length;
                        const complete = total > 0 && done === total;
                        const active = activeSpot?.id === sp.id;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            onClick={() => setSelectedSpotId(sp.id)}
                            className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left text-xs transition-colors"
                            style={{
                              borderColor: active ? 'var(--accent-sky)' : 'transparent',
                              backgroundColor: active ? 'var(--accent-sky-dim)' : 'transparent',
                              color: active ? 'var(--accent-sky)' : 'var(--text-secondary)',
                            }}
                          >
                            <span className="flex min-w-0 items-center gap-1">
                              {sp.kind === 'spear' && <Target className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-sky)' }} />}
                              {sp.kind === 'ocean' && <Anchor className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-blue)' }} />}
                              <span className="truncate font-medium">{sp.nameTw}</span>
                            </span>
                            <span
                              className="tabular-nums flex shrink-0 items-center gap-1 text-[11px] font-semibold"
                              style={{ color: complete ? 'var(--accent-emerald)' : 'var(--text-muted)' }}
                            >
                              {complete && <CheckCircle2 className="h-3 w-3" />}
                              {done}/{total}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>

      {/* Column 3: Active Spot Fish List */}
      <section className="ff-card p-3 sm:p-4">
        {activeSpot ? (
          <>
            <div
              className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h2 className="flex flex-wrap items-center gap-1.5 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {activeRegion && (
                    <>
                      <span className="text-sm font-medium" style={{ color: 'var(--accent-gold)' }}>
                        {activeRegion.regionName}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>›</span>
                    </>
                  )}
                  <span>{formatSpotDisplay(activeSpot)}</span>
                  <span className="tabular-nums text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                    ({activeSpot.x}, {activeSpot.y})
                  </span>
                </h2>
                <p className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Lv.{activeSpot.level}
                  {activeSpot.aetheryteTw ? ` ・ 傳送：${activeSpot.aetheryteTw}` : ''}
                  {` ・ 已釣獲 ${checkedOnSpot} / ${spotAllIds.length}`}
                </p>
              </div>

              {spotAllIds.length > 0 && (
                <label
                  className="ff-check-label ff-check-label-text rounded-lg border px-3 text-xs font-semibold"
                  style={{
                    borderColor: allChecked ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-strong)',
                    backgroundColor: allChecked ? 'var(--accent-emerald-dim)' : 'var(--bg-elevated)',
                    color: allChecked ? 'var(--accent-emerald)' : 'var(--text-primary)',
                  }}
                >
                  <input
                    ref={bulkCheckRef}
                    type="checkbox"
                    className="ff-checkbox ff-checkbox--sky"
                    checked={allChecked}
                    onChange={() => onBulkSetItems(spotAllIds, !allChecked)}
                  />
                  <span>{allChecked ? '取消本釣場勾選' : '本釣場全選（標記已釣）'}</span>
                </label>
              )}
            </div>

            {spotFish.length === 0 ? (
              <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                此釣場目前沒有符合篩選條件的魚類。
              </div>
            ) : (
              <div className="space-y-2">
                {spotFish.map((fish) => (
                  <FishRow
                    key={fish.id}
                    fish={fish}
                    dataset={dataset}
                    spotById={spotById}
                    nowMs={nowMs}
                    checked={checkedSet.has(fish.id)}
                    ownedFolkloreIds={ownedFolkloreIds}
                    onToggle={onToggleItem}
                    onCopyText={onCopyText}
                    preferredSpotId={activeSpot.id}
                    deferred={false}
                  />
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            沒有符合條件的釣場。
          </div>
        )}
      </section>
    </div>
  );
}

/* ==================== Sub-view 2: Timed Fish Radar ==================== */
function FishRadarSubView({
  dataset,
  spotById,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  copyChannel = '/e',
  fishMatchesFilters,
  onToggleItem,
  onCopyText,
}: {
  dataset: FishingDataset;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  copyChannel?: CopyChannel;
  fishMatchesFilters: (f: FishRecord) => boolean;
  onToggleItem: (id: number) => void;
  onCopyText: (text: string, label: string) => void;
}) {
  const [onlyUnchecked, setOnlyUnchecked] = useState(true);
  const [onlyOwnedBook, setOnlyOwnedBook] = useState(false);
  const [noWeatherOnly, setNoWeatherOnly] = useState(false);
  const [upcomingLimit, setUpcomingLimit] = useState(60);

  const { activeList, upcomingList } = useMemo(() => {
    const entries: Array<{
      fish: FishRecord;
      src: FishSourceInfo;
      win: ReturnType<typeof getNodeWindowState>;
    }> = [];

    for (const f of dataset.fishes) {
      if (!f.isTimed) continue;
      if (onlyUnchecked && checkedSet.has(f.id)) continue;
      if (onlyOwnedBook && f.folkloreBookId && !ownedFolkloreIds.has(f.folkloreBookId)) continue;
      if (noWeatherOnly && f.hasWeather) continue;
      if (!fishMatchesFilters(f)) continue;

      const timedSrc = f.sources.find((s) => s.spawn !== undefined && s.durationHours);
      if (!timedSrc || timedSrc.spawn === undefined || !timedSrc.durationHours) continue;

      const win = getNodeWindowState([timedSrc.spawn], timedSrc.durationHours * 60, nowMs);
      entries.push({ fish: f, src: timedSrc, win });
    }

    return {
      activeList: entries
        .filter((e) => e.win.isActive)
        .sort((a, b) => (a.win.remainingRealSeconds ?? 0) - (b.win.remainingRealSeconds ?? 0)),
      upcomingList: entries
        .filter((e) => !e.win.isActive)
        .sort((a, b) => a.win.secondsUntilNext - b.win.secondsUntilNext),
    };
  }, [dataset.fishes, nowMs, checkedSet, ownedFolkloreIds, onlyUnchecked, onlyOwnedBook, noWeatherOnly, fishMatchesFilters]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <label
          className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
          style={{
            borderColor: onlyUnchecked ? 'rgba(56, 189, 248, 0.45)' : 'var(--border-subtle)',
            backgroundColor: onlyUnchecked ? 'var(--accent-sky-dim)' : 'var(--bg-surface)',
            color: onlyUnchecked ? 'var(--accent-sky)' : 'var(--text-secondary)',
          }}
        >
          <input type="checkbox" className="ff-checkbox ff-checkbox--sky" checked={onlyUnchecked} onChange={(e) => setOnlyUnchecked(e.target.checked)} />
          <span>只顯示未釣獲</span>
        </label>

        <label
          className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
          style={{
            borderColor: onlyOwnedBook ? 'rgba(192, 132, 252, 0.45)' : 'var(--border-subtle)',
            backgroundColor: onlyOwnedBook ? 'var(--accent-purple-dim)' : 'var(--bg-surface)',
            color: onlyOwnedBook ? 'var(--accent-purple)' : 'var(--text-secondary)',
          }}
        >
          <input type="checkbox" className="ff-checkbox ff-checkbox--sky" checked={onlyOwnedBook} onChange={(e) => setOnlyOwnedBook(e.target.checked)} />
          <span>只看免書／已購傳承錄</span>
        </label>

        <label
          className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
          style={{
            borderColor: noWeatherOnly ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-subtle)',
            backgroundColor: noWeatherOnly ? 'var(--accent-emerald-dim)' : 'var(--bg-surface)',
            color: noWeatherOnly ? 'var(--accent-emerald)' : 'var(--text-secondary)',
          }}
        >
          <input type="checkbox" className="ff-checkbox ff-checkbox--sky" checked={noWeatherOnly} onChange={(e) => setNoWeatherOnly(e.target.checked)} />
          <span>只看無天氣限制</span>
        </label>
      </div>

      <section className="ff-card p-3 sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <Radio className="h-4 w-4 animate-pulse" style={{ color: 'var(--accent-rose)' }} />
          <h2 className="text-base font-bold">可釣時段中（Active Now）</h2>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-rose-dim)', color: 'var(--accent-rose)' }}>
            {activeList.length}
          </span>
        </div>
        {activeList.length === 0 ? (
          <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>目前 ET 時段無符合條件的限時魚。</div>
        ) : (
          <div className="space-y-2">
            {activeList.slice(0, 60).map(({ fish, src }) => (
              <FishRow
                key={fish.id}
                fish={fish}
                dataset={dataset}
                spotById={spotById}
                nowMs={nowMs}
                checked={checkedSet.has(fish.id)}
                ownedFolkloreIds={ownedFolkloreIds}
                copyChannel={copyChannel}
                onToggle={onToggleItem}
                onCopyText={onCopyText}
                preferredSpotId={src.spotId}
              />
            ))}
          </div>
        )}
      </section>

      <section className="ff-card p-3 sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
          <h2 className="text-base font-bold">即將開放（Upcoming）</h2>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
            {upcomingList.length}
          </span>
        </div>
        {upcomingList.length === 0 ? (
          <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>無待開放的限時魚。</div>
        ) : (
          <div className="space-y-2">
            {upcomingList.slice(0, upcomingLimit).map(({ fish, src, win }) => (
              <div key={fish.id} className="space-y-1">
                <div className="tabular-nums flex items-center gap-2 pl-2 text-[11px]" style={{ color: 'var(--accent-amber)' }}>
                  <span>{formatDuration(win.secondsUntilNext)} 後開放（本地 {formatLocalClock(win.nextLocalTime)}）</span>
                  <span style={{ color: 'var(--text-muted)' }}>
                    {formatEtWindows([src.spawn!], (src.durationHours ?? 2) * 60)}
                  </span>
                </div>
                <FishRow
                  fish={fish}
                  dataset={dataset}
                  spotById={spotById}
                  nowMs={nowMs}
                  checked={checkedSet.has(fish.id)}
                  ownedFolkloreIds={ownedFolkloreIds}
                  copyChannel={copyChannel}
                  onToggle={onToggleItem}
                  onCopyText={onCopyText}
                  preferredSpotId={src.spotId}
                />
              </div>
            ))}
            {upcomingList.length > upcomingLimit && (
              <button
                type="button"
                className="btn-surface mx-auto mt-2 flex"
                onClick={() => setUpcomingLimit((n) => n + 60)}
              >
                顯示更多（剩餘 {upcomingList.length - upcomingLimit} 種）
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

/* ==================== Sub-view 3: Fast Path to Fisher VII ==================== */
const FAST_SHADOW_LABELS: Record<number, string> = { 0: '小', 1: '中', 2: '大' };

function summarizeSpotPreparation(
  spot: FishingSpotRecord,
  fishes: FishRecord[],
  dataset: FishingDataset
): { kind: 'bait' | 'shadow'; text: string } | null {
  if (fishes.length === 0) return null;
  if (spot.kind === 'spear') {
    const counts = new Map<number, number>();
    for (const f of fishes) {
      const s = f.sources.find((x) => x.spotId === spot.id) ?? f.sources[0];
      if (s?.shadowSize !== undefined) {
        counts.set(s.shadowSize, (counts.get(s.shadowSize) ?? 0) + 1);
      }
    }
    if (counts.size === 0) return null;
    const parts = [0, 1, 2]
      .filter((sz) => (counts.get(sz) ?? 0) > 0)
      .map((sz) => `${FAST_SHADOW_LABELS[sz]}影 (${counts.get(sz)})`);
    return { kind: 'shadow', text: parts.join('・') };
  }

  const baitCounts = new Map<number, number>();
  for (const f of fishes) {
    const s = f.sources.find((x) => x.spotId === spot.id) ?? f.sources[0];
    if (s?.baitId) baitCounts.set(s.baitId, (baitCounts.get(s.baitId) ?? 0) + 1);
  }
  if (baitCounts.size === 0) return null;
  const top = [...baitCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([bid, cnt]) => {
      const info = dataset.baits[bid];
      if (!info) return `#${bid} (${cnt})`;
      return info.isFish ? `以小釣大:${info.nameTw} (${cnt})` : `${info.nameTw} (${cnt})`;
    });
  return { kind: 'bait', text: top.join('・') };
}

function FishFastPathSubView({
  dataset,
  spotById,
  nowMs,
  fshCount,
  checkedSet,
  ownedFolkloreIds,
  copyChannel = '/e',
  friendUncheckedOnlySet = null,
  onToggleItem,
  onToggleFolkloreBook,
  onCopyText,
}: {
  dataset: FishingDataset;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  fshCount: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  copyChannel?: CopyChannel;
  friendUncheckedOnlySet?: Set<number> | null;
  onToggleItem: (id: number) => void;
  onToggleFolkloreBook: (bookId: number) => void;
  onCopyText: (text: string, label: string) => void;
}) {
  const [viewMode, setViewMode] = useState<'byMap' | 'bySpot' | 'byTier'>('byMap');
  const [selectedTiers, setSelectedTiers] = useState<number[]>([1, 2]);
  const [includeOcean, setIncludeOcean] = useState(true);
  const [onlyOwnedT4, setOnlyOwnedT4] = useState(true);
  const [sortLocked, setSortLocked] = useState(false);
  const [lockedOrder, setLockedOrder] = useState<number[]>([]);
  const [lockedSpotOrder, setLockedSpotOrder] = useState<number[]>([]);
  const [lockedFishBySpot, setLockedFishBySpot] = useState<Record<number, number[]>>({});
  const [expandedMaps, setExpandedMaps] = useState<Set<number>>(new Set());
  const [expandedSpots, setExpandedSpots] = useState<Set<number>>(new Set());
  const [mapLimit, setMapLimit] = useState(20);
  const [spotLimit, setSpotLimit] = useState(30);
  const [openBooks, setOpenBooks] = useState(false);

  const [openTier, setOpenTier] = useState<Record<number, boolean>>({ 1: true, 2: false, 3: false, 4: false });
  const [limits, setLimits] = useState<Record<number, number>>({ 1: 50, 2: 50, 3: 50, 4: 50 });

  const meta = dataset.meta.targets;
  const gapVII = Math.max(0, meta.vii - fshCount);

  const fishById = useMemo(() => new Map(dataset.fishes.map((f) => [f.id, f])), [dataset.fishes]);
  const t1 = useMemo(() => dataset.fishes.filter((f) => f.tier === 1), [dataset.fishes]);
  const t2 = useMemo(() => dataset.fishes.filter((f) => f.tier === 2), [dataset.fishes]);
  const t3 = useMemo(() => dataset.fishes.filter((f) => f.tier === 3), [dataset.fishes]);
  const t4 = useMemo(() => dataset.fishes.filter((f) => f.tier === 4), [dataset.fishes]);

  const t1u = t1.filter((f) => !checkedSet.has(f.id));
  const t2u = t2.filter((f) => !checkedSet.has(f.id));
  const t3u = t3.filter((f) => !checkedSet.has(f.id));
  const t4u = t4.filter((f) => !checkedSet.has(f.id));
  const easyPool = t1u.length + t2u.length;

  const coopMode = Boolean(friendUncheckedOnlySet);
  const filterMutual = (arr: FishRecord[]) =>
    friendUncheckedOnlySet ? arr.filter((f) => !friendUncheckedOnlySet.has(f.id)) : arr;
  const t1Display = filterMutual(t1u);
  const t2Display = filterMutual(t2u);
  const t3Display = filterMutual(t3u);
  const t4Display = filterMutual(t4u);

  const isFishInPool = (f: FishRecord): boolean => {
    if (!selectedTiers.includes(f.tier)) return false;
    if (!includeOcean && f.isOcean) return false;
    if (f.tier === 4 && onlyOwnedT4 && f.folkloreBookId && !ownedFolkloreIds.has(f.folkloreBookId)) return false;
    if (friendUncheckedOnlySet && friendUncheckedOnlySet.has(f.id)) return false;
    return true;
  };

  const unlockSort = () => {
    setSortLocked(false);
    setLockedOrder([]);
    setLockedSpotOrder([]);
    setLockedFishBySpot({});
  };

  useEffect(() => {
    unlockSort();
  }, [friendUncheckedOnlySet]);

  const togglePoolTier = (t: number) => {
    unlockSort();
    setSelectedTiers((prev) => {
      if (prev.includes(t)) {
        const next = prev.filter((x) => x !== t);
        return next.length > 0 ? next : prev;
      }
      return [...prev, t].sort((a, b) => a - b);
    });
  };

  // Build spot-level sweep entries
  const spotSweepList = useMemo(() => {
    const orderRank =
      sortLocked && lockedSpotOrder.length > 0
        ? new Map(lockedSpotOrder.map((id, i) => [id, i]))
        : null;
    const list = dataset.spots
      .map((sp) => {
        if (!includeOcean && sp.kind === 'ocean') return null;
        const poolFish = sp.fishIds
          .map((id) => fishById.get(id))
          .filter((f): f is FishRecord => Boolean(f && isFishInPool(f)));
        if (poolFish.length === 0) return null;

        const uncheckedFish = poolFish.filter((f) => !checkedSet.has(f.id));
        const fishOrder = sortLocked ? lockedFishBySpot[sp.id] : undefined;
        const fishRank = fishOrder ? new Map(fishOrder.map((id, i) => [id, i])) : null;

        const orderedFish = (sortLocked ? poolFish.filter((f) => fishRank?.has(f.id) || !checkedSet.has(f.id)) : uncheckedFish).sort(
          (a, b) => {
            if (fishRank) {
              const ra = fishRank.get(a.id);
              const rb = fishRank.get(b.id);
              if (ra !== undefined && rb !== undefined) return ra - rb;
              if (ra !== undefined) return -1;
              if (rb !== undefined) return 1;
            }
            if (a.tier !== b.tier) return a.tier - b.tier;
            return a.level - b.level;
          }
        );

        if (orderedFish.length === 0) return null;

        const reg = getRegionForSpot(sp);
        const prep = summarizeSpotPreparation(sp, uncheckedFish.length > 0 ? uncheckedFish : orderedFish, dataset);
        return {
          spot: sp,
          regionName: reg.regionName,
          regionOrder: reg.regionOrder,
          fishes: orderedFish,
          uncheckedCount: uncheckedFish.length,
          poolTotal: poolFish.length,
          prep,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    list.sort((a, b) => {
      if (orderRank) {
        const ra = orderRank.get(a.spot.id);
        const rb = orderRank.get(b.spot.id);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
      }
      if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
      if (a.spot.expansion !== b.spot.expansion) return a.spot.expansion - b.spot.expansion;
      return a.spot.level - b.spot.level;
    });

    return list;
  }, [dataset, fishById, checkedSet, friendUncheckedOnlySet, selectedTiers, includeOcean, onlyOwnedT4, ownedFolkloreIds, sortLocked, lockedSpotOrder, lockedFishBySpot]);

  // Build map-level grouped sweep entries (deduplicated new fish per map!)
  const mapSweepList = useMemo(() => {
    const orderRank = sortLocked && viewMode === 'byMap' ? new Map(lockedOrder.map((id, i) => [id, i])) : null;
    const mapBuckets = new Map<
      number,
      {
        mapId: number;
        zoneNameTw: string;
        regionName: string;
        expansion: number;
        aetherytes: Set<string>;
        spots: typeof spotSweepList;
        uncheckedIdSet: Set<number>;
        poolIdSet: Set<number>;
      }
    >();

    for (const entry of spotSweepList) {
      const mid = entry.spot.mapId;
      if (!mapBuckets.has(mid)) {
        mapBuckets.set(mid, {
          mapId: mid,
          zoneNameTw: entry.spot.zoneNameTw,
          regionName: entry.regionName,
          expansion: entry.spot.expansion,
          aetherytes: new Set(),
          spots: [],
          uncheckedIdSet: new Set(),
          poolIdSet: new Set(),
        });
      }
      const b = mapBuckets.get(mid)!;
      b.spots.push(entry);
      if (entry.spot.aetheryteTw) b.aetherytes.add(entry.spot.aetheryteTw);
      for (const f of entry.fishes) {
        b.poolIdSet.add(f.id);
        if (!checkedSet.has(f.id)) b.uncheckedIdSet.add(f.id);
      }
    }

    const list = [...mapBuckets.values()].map((b) => ({
      ...b,
      aetheryteList: [...b.aetherytes],
      uncheckedCount: b.uncheckedIdSet.size,
      poolTotal: b.poolIdSet.size,
    }));

    list.sort((a, b) => {
      if (orderRank) {
        const ra = orderRank.get(a.mapId);
        const rb = orderRank.get(b.mapId);
        if (ra !== undefined && rb !== undefined) return ra - rb;
        if (ra !== undefined) return -1;
        if (rb !== undefined) return 1;
      }
      if (b.uncheckedCount !== a.uncheckedCount) return b.uncheckedCount - a.uncheckedCount;
      if (b.spots.length !== a.spots.length) return b.spots.length - a.spots.length;
      return a.expansion - b.expansion;
    });

    return list;
  }, [spotSweepList, checkedSet, sortLocked, viewMode, lockedOrder]);

  const handleToggleLock = () => {
    if (!sortLocked) {
      const fishSnap: Record<number, number[]> = {};
      for (const s of spotSweepList) fishSnap[s.spot.id] = s.fishes.map((f) => f.id);
      setLockedFishBySpot(fishSnap);
      setLockedSpotOrder(spotSweepList.map((s) => s.spot.id));
      setLockedOrder(viewMode === 'byMap' ? mapSweepList.map((m) => m.mapId) : spotSweepList.map((s) => s.spot.id));
      setSortLocked(true);
    } else {
      unlockSort();
    }
  };

  const unownedBookRanking = useMemo(() => {
    return dataset.folkloreBooks
      .filter((b) => !ownedFolkloreIds.has(b.id))
      .map((b) => ({
        book: b,
        unlockCount: b.itemIds.filter((id) => !checkedSet.has(id)).length,
        totalCount: b.itemIds.length,
      }))
      .sort((a, b) => b.unlockCount - a.unlockCount || a.book.expansion - b.book.expansion);
  }, [dataset.folkloreBooks, ownedFolkloreIds, checkedSet]);

  const renderSpotCard = (entry: (typeof spotSweepList)[number], nested = false) => {
    const spId = entry.spot.id;
    const isExpanded = expandedSpots.has(spId);
    const allDone = entry.uncheckedCount === 0;

    return (
      <div
        key={spId}
        className="overflow-hidden rounded-lg border"
        style={{
          borderColor: allDone ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-subtle)',
          backgroundColor: nested ? 'var(--bg-canvas)' : 'var(--bg-surface)',
        }}
      >
        <button
          type="button"
          aria-expanded={isExpanded}
          onClick={() =>
            setExpandedSpots((prev) => {
              const next = new Set(prev);
              if (next.has(spId)) next.delete(spId);
              else next.add(spId);
              return next;
            })
          }
          className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-[var(--bg-hover)]"
        >
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            {isExpanded ? (
              <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-sky)' }} />
            ) : (
              <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            )}
            {entry.spot.kind === 'spear' && <Target className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sky)' }} />}
            {entry.spot.kind === 'ocean' && <Anchor className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-blue)' }} />}
            <span className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              {nested ? entry.spot.nameTw : formatSpotDisplay(entry.spot)}
            </span>
            <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
              ({entry.spot.x}, {entry.spot.y}) Lv.{entry.spot.level}
            </span>
            {!nested && entry.spot.aetheryteTw && (
              <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                <Navigation className="h-3 w-3" /> {entry.spot.aetheryteTw}
              </span>
            )}
            <span
              className="ff-badge tabular-nums"
              style={{
                backgroundColor: allDone ? 'var(--accent-emerald-dim)' : 'var(--accent-sky-dim)',
                color: allDone ? 'var(--accent-emerald)' : 'var(--accent-sky)',
              }}
            >
              {allDone ? '✓ 此點已清' : `未釣 ${entry.uncheckedCount} 種`}
            </span>
          </div>

          {entry.prep && (
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {entry.prep.kind === 'bait' ? '常用餌：' : '魚影：'}
              {entry.prep.text}
            </span>
          )}
        </button>

        {isExpanded && (
          <div className="space-y-2 border-t p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            {entry.fishes.map((fish) => (
              <FishRow
                key={`${spId}-${fish.id}`}
                fish={fish}
                dataset={dataset}
                spotById={spotById}
                nowMs={nowMs}
                checked={checkedSet.has(fish.id)}
                ownedFolkloreIds={ownedFolkloreIds}
                copyChannel={copyChannel}
                onToggle={onToggleItem}
                onCopyText={onCopyText}
                preferredSpotId={spId}
              />
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderTier = (
    tier: 1 | 2 | 3 | 4,
    title: string,
    color: string,
    bg: string,
    total: number,
    unchecked: FishRecord[]
  ) => (
    <section className="ff-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpenTier((p) => ({ ...p, [tier]: !p[tier] }))}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left"
        style={{ backgroundColor: 'var(--bg-elevated)' }}
        aria-expanded={openTier[tier]}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-bold" style={{ color }}>{title}</span>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: bg, color }}>
            {coopMode
              ? unchecked.length === 0
                ? '共同未釣 0'
                : `共同未釣 ${unchecked.length} / ${total}`
              : unchecked.length === 0
                ? `✓ 全清 (${total})`
                : `剩餘 ${unchecked.length} / ${total}`}
          </span>
        </div>
        {openTier[tier] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {openTier[tier] && (
        <div className="space-y-2 p-3">
          {unchecked.length === 0 ? (
            <div className="py-4 text-center text-xs" style={{ color: coopMode ? 'var(--text-muted)' : 'var(--accent-emerald)' }}>
              {coopMode ? '沒有兩人共同未釣的魚類。' : '✓ 此分級已全部釣獲完成！'}
            </div>
          ) : (
            <>
              {unchecked.slice(0, limits[tier]).map((fish) => (
                <FishRow
                  key={fish.id}
                  fish={fish}
                  dataset={dataset}
                  spotById={spotById}
                  nowMs={nowMs}
                  checked={checkedSet.has(fish.id)}
                  ownedFolkloreIds={ownedFolkloreIds}
                  copyChannel={copyChannel}
                  onToggle={onToggleItem}
                  onCopyText={onCopyText}
                />
              ))}
              {unchecked.length > limits[tier] && (
                <button
                  type="button"
                  className="btn-surface mx-auto mt-2 flex"
                  onClick={() => setLimits((p) => ({ ...p, [tier]: p[tier] + 50 }))}
                >
                  顯示更多（剩餘 {unchecked.length - limits[tier]} 種）
                </button>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-4">
      {/* Top Gap Summary Banner */}
      <div
        className="ff-card p-4"
        style={{
          borderColor: gapVII === 0 ? 'rgba(52, 211, 153, 0.5)' : 'var(--border-strong)',
          background:
            gapVII === 0
              ? 'linear-gradient(135deg, rgba(52, 211, 153, 0.12), var(--bg-surface))'
              : 'linear-gradient(135deg, rgba(56, 189, 248, 0.1), var(--bg-surface))',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-bold">
              {gapVII === 0 ? (
                <>
                  <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--accent-emerald)' }} />
                  恭喜！你已經達成「{meta.labelVII}」({fshCount} / {meta.vii})
                </>
              ) : (
                <>
                  <Trophy className="h-5 w-5" style={{ color: 'var(--accent-sky)' }} />
                  距離「{meta.labelVII}」仲差 <span className="tabular-nums" style={{ color: 'var(--accent-sky)' }}>{gapVII}</span> 種！
                </>
              )}
            </div>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {gapVII === 0 ? (
                <>可以繼續衝擊「{meta.labelVIII}」（仲差 {Math.max(0, meta.viii - fshCount)} 種）。</>
              ) : t1u.length >= gapVII ? (
                <>只釣 <strong>Tier 1 常駐無限制魚（{t1u.length}）</strong> 就已經夠達標！建議直接按下方「地圖集中排行」一飛掃多點最省時間。</>
              ) : easyPool >= gapVII ? (
                <>
                  只需清 <strong>T1 常駐（{t1u.length}）＋ T2 刺魚＆出海垂釣（{t2u.length}）＝ {easyPool} 種</strong> 就達標，唔使追天氣魚王／傳承錄！按「地圖集中排行」效率最高。
                </>
              ) : (
                <>常駐＋刺魚＋出海共 {easyPool} 種，可於下方勾選加入 T3 免書特殊魚或 T4 傳承錄一併掃圖。</>
              )}
            </p>
          </div>

          <div className="tabular-nums text-right text-xs" style={{ color: 'var(--text-muted)' }}>
            <div>T1 常駐：{t1.length - t1u.length}/{t1.length}</div>
            <div>T2 刺魚/出海：{t2.length - t2u.length}/{t2.length}</div>
            <div>T3 免書特殊：{t3.length - t3u.length}/{t3.length}</div>
            <div>T4 傳承錄：{t4.length - t4u.length}/{t4.length}</div>
          </div>
        </div>
      </div>

      {/* Mode Switcher & Pool Controls */}
      <div className="ff-card flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex overflow-hidden rounded-md border text-xs"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
          >
            {(
              [
                { id: 'byMap', label: '按地圖集中（推薦）' },
                { id: 'bySpot', label: '按單一釣場排行' },
                { id: 'byTier', label: '按難度分級列表' },
              ] as const
            ).map((opt) => {
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setViewMode(opt.id);
                    unlockSort();
                  }}
                  className="cursor-pointer px-2.5 py-1.5 font-medium transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-sky-dim)' : 'transparent',
                    color: active ? 'var(--accent-sky)' : 'var(--text-secondary)',
                  }}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          {viewMode !== 'byTier' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={sortLocked}
                onClick={handleToggleLock}
                className="btn-surface text-xs"
                style={{
                  borderColor: sortLocked ? 'var(--accent-sky)' : 'var(--border-subtle)',
                  backgroundColor: sortLocked ? 'var(--accent-sky-dim)' : 'var(--bg-elevated)',
                  color: sortLocked ? 'var(--accent-sky)' : 'var(--text-primary)',
                }}
              >
                {sortLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                <span>{sortLocked ? '已鎖定排序' : '鎖定排序'}</span>
              </button>
              {viewMode === 'byMap' && (
                <button
                  type="button"
                  className="btn-surface text-xs"
                  onClick={() =>
                    setExpandedMaps(
                      expandedMaps.size === mapSweepList.length ? new Set() : new Set(mapSweepList.map((m) => m.mapId))
                    )
                  }
                >
                  {expandedMaps.size === mapSweepList.length ? '全部收合' : '全部展開'}
                </button>
              )}
            </div>
          )}
        </div>

        {viewMode !== 'byTier' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span style={{ color: 'var(--text-muted)' }}>計入分級：</span>
            {(
              [
                { t: 1, label: 'T1 常駐無限制' },
                { t: 2, label: 'T2 刺魚／出海' },
                { t: 3, label: 'T3 免書特殊' },
                { t: 4, label: 'T4 傳承錄' },
              ] as const
            ).map(({ t, label }) => {
              const active = selectedTiers.includes(t);
              return (
                <label
                  key={t}
                  className="ff-check-label ff-check-label-text rounded-md border px-2 py-0.5 text-xs font-medium"
                  style={{
                    minBlockSize: '32px',
                    borderColor: active ? 'rgba(56, 189, 248, 0.45)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-sky-dim)' : 'var(--bg-canvas)',
                    color: active ? 'var(--accent-sky)' : 'var(--text-secondary)',
                  }}
                >
                  <input
                    type="checkbox"
                    className="ff-checkbox ff-checkbox--sky"
                    style={{ inlineSize: '1rem', height: '1rem' }}
                    checked={active}
                    onChange={() => togglePoolTier(t)}
                  />
                  <span>{label}</span>
                </label>
              );
            })}

            {selectedTiers.includes(2) && (
              <label
                className="ff-check-label ff-check-label-text ml-1 rounded-md border px-2 py-0.5 text-xs font-medium"
                style={{
                  minBlockSize: '32px',
                  borderColor: includeOcean ? 'rgba(96, 165, 250, 0.45)' : 'var(--border-subtle)',
                  backgroundColor: includeOcean ? 'var(--accent-blue-dim)' : 'var(--bg-canvas)',
                  color: includeOcean ? 'var(--accent-blue)' : 'var(--text-muted)',
                }}
              >
                <input
                  type="checkbox"
                  className="ff-checkbox ff-checkbox--sky"
                  style={{ inlineSize: '1rem', height: '1rem' }}
                  checked={includeOcean}
                  onChange={(e) => {
                    unlockSort();
                    setIncludeOcean(e.target.checked);
                  }}
                />
                <span>含出海垂釣</span>
              </label>
            )}

            {selectedTiers.includes(4) && (
              <label
                className="ff-check-label ff-check-label-text rounded-md border px-2 py-0.5 text-xs font-medium"
                style={{
                  minBlockSize: '32px',
                  borderColor: onlyOwnedT4 ? 'rgba(192, 132, 252, 0.45)' : 'var(--border-subtle)',
                  backgroundColor: onlyOwnedT4 ? 'var(--accent-purple-dim)' : 'var(--bg-canvas)',
                  color: onlyOwnedT4 ? 'var(--accent-purple)' : 'var(--text-muted)',
                }}
              >
                <input
                  type="checkbox"
                  className="ff-checkbox ff-checkbox--sky"
                  style={{ inlineSize: '1rem', height: '1rem' }}
                  checked={onlyOwnedT4}
                  onChange={(e) => {
                    unlockSort();
                    setOnlyOwnedT4(e.target.checked);
                  }}
                />
                <span>T4 只看已購書</span>
              </label>
            )}
          </div>
        )}
      </div>

      {/* Mode 1: By Map (Grouped, Deduplicated) */}
      {viewMode === 'byMap' && (
        <div className="space-y-3">
          {mapSweepList.length === 0 ? (
            <div className="ff-card py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              所選分級項目已全部釣獲完成！可勾選其他分級繼續挑戰。
            </div>
          ) : (
            <>
              {mapSweepList.slice(0, mapLimit).map((m) => {
                const isOpen = expandedMaps.has(m.mapId);
                const allDone = m.uncheckedCount === 0;
                return (
                  <section key={m.mapId} className="ff-card deferred-row overflow-hidden">
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      onClick={() =>
                        setExpandedMaps((prev) => {
                          const next = new Set(prev);
                          if (next.has(m.mapId)) next.delete(m.mapId);
                          else next.add(m.mapId);
                          return next;
                        })
                      }
                      className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 text-left transition-colors hover:bg-[var(--bg-hover)]"
                      style={{ backgroundColor: 'var(--bg-elevated)' }}
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-sky)' }} />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        )}
                        <MapPin className="h-4 w-4 shrink-0" style={{ color: allDone ? 'var(--accent-emerald)' : 'var(--accent-sky)' }} />
                        <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {m.zoneNameTw}
                        </span>
                        <span className="ff-badge" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--accent-gold)' }}>
                          {m.regionName}
                        </span>
                        <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                          {m.expansion}.0
                        </span>
                        <span
                          className="ff-badge tabular-nums font-bold"
                          style={{
                            backgroundColor: allDone ? 'var(--accent-emerald-dim)' : 'var(--accent-sky-dim)',
                            color: allDone ? 'var(--accent-emerald)' : 'var(--accent-sky)',
                          }}
                        >
                          {allDone ? '✓ 本圖全清' : `未釣新魚 ${m.uncheckedCount} 種`}
                        </span>
                        <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>
                          （{m.spots.length} 個釣場）
                        </span>
                      </div>

                      {m.aetheryteList.length > 0 && (
                        <span className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <Navigation className="h-3 w-3" />
                          {m.aetheryteList.slice(0, 3).join('・')}
                        </span>
                      )}
                    </button>

                    {isOpen && (
                      <div className="space-y-2 p-3">
                        {m.spots.map((entry) => renderSpotCard(entry, true))}
                      </div>
                    )}
                  </section>
                );
              })}

              {mapSweepList.length > mapLimit && (
                <button
                  type="button"
                  className="btn-surface mx-auto flex"
                  onClick={() => setMapLimit((n) => n + 20)}
                >
                  顯示更多地圖（剩餘 {mapSweepList.length - mapLimit} 張）
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Mode 2: Flat Top Spots Ranking */}
      {viewMode === 'bySpot' && (
        <div className="space-y-2.5">
          {spotSweepList.length === 0 ? (
            <div className="ff-card py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              所選分級項目已全部釣獲完成！
            </div>
          ) : (
            <>
              {spotSweepList.slice(0, spotLimit).map((entry) => renderSpotCard(entry, false))}
              {spotSweepList.length > spotLimit && (
                <button
                  type="button"
                  className="btn-surface mx-auto flex"
                  onClick={() => setSpotLimit((n) => n + 30)}
                >
                  顯示更多釣場（剩餘 {spotSweepList.length - spotLimit} 個）
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* Mode 3: Original Tier List */}
      {viewMode === 'byTier' && (
        <div className="space-y-3">
          {renderTier(1, 'Tier 1：常駐無限制魚（隨時可釣、零門檻）', 'var(--accent-emerald)', 'var(--accent-emerald-dim)', t1.length, t1Display)}
          {renderTier(2, 'Tier 2：刺魚 ＆ 出海垂釣（快速衝種數捷徑）', 'var(--accent-sky)', 'var(--accent-sky-dim)', t2.length, t2Display)}
          {renderTier(3, 'Tier 3：限時／天氣／魚識（免傳承錄）', 'var(--accent-amber)', 'var(--accent-amber-dim)', t3.length, t3Display)}
          {renderTier(4, 'Tier 4：魚類傳承錄魚', 'var(--accent-purple)', 'var(--accent-purple-dim)', t4.length, t4Display)}
        </div>
      )}

      {/* Always-available Unowned Fisher Folklore CP Ranking */}
      {unownedBookRanking.length > 0 && (
        <section className="ff-card overflow-hidden">
          <button
            type="button"
            onClick={() => setOpenBooks((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left"
            style={{ backgroundColor: 'var(--bg-elevated)' }}
            aria-expanded={openBooks}
          >
            <div className="flex flex-wrap items-center gap-2">
              <BookOpen className="h-4 w-4" style={{ color: 'var(--accent-purple)' }} />
              <span className="font-bold" style={{ color: 'var(--accent-purple)' }}>
                未購魚類傳承錄 CP 值排行（衝筆記8／補漏參考）
              </span>
              <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-purple-dim)', color: 'var(--accent-purple)' }}>
                未購 {unownedBookRanking.length} 本
              </span>
            </div>
            {openBooks ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </button>

          {openBooks && (
            <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {unownedBookRanking.map(({ book, unlockCount, totalCount }) => (
                <div
                  key={book.id}
                  className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {book.nameTw}
                    </div>
                    <div className="tabular-nums mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {book.expansion}.0 ・ 可解鎖 <strong style={{ color: 'var(--accent-sky)' }}>{unlockCount}</strong> 種未釣（共 {totalCount}）
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn-surface shrink-0 px-2 py-1 text-[11px]"
                    onClick={() => onToggleFolkloreBook(book.id)}
                  >
                    標記已購
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
