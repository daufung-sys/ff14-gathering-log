import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Clock, Lock, MapPin, Navigation, Unlock } from 'lucide-react';
import type { CopyChannel, GatheringItemRecord } from '../types';
import { formatDuration, getNodeWindowState } from '../utils/eorzeaTime';
import { ItemRow } from './ItemRow';

interface ZoneSweepViewProps {
  items: GatheringItemRecord[];
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  copyChannel?: CopyChannel;
  onToggleItem: (id: number) => void;
  onBulkSetItems: (ids: number[], checked: boolean) => void;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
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

interface ZoneBucket {
  mapId: number;
  zoneId: number;
  zoneNameTw: string;
  expansion: number;
  items: GatheringItemRecord[];
  uncheckedCount: number;
  aetherytes: string[];
  bestTime: ItemTimeInfo | null;
}

export function ZoneSweepView({
  items,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  sharedItemCredit,
  copyChannel = '/e',
  onToggleItem,
  onBulkSetItems,
  onSetSharedItemCredit,
  onCopyText,
}: ZoneSweepViewProps) {
  const [sortMode, setSortMode] = useState<'expansion' | 'unchecked' | 'time'>('unchecked');
  const [sortLocked, setSortLocked] = useState(false);
  const [lockedMapOrder, setLockedMapOrder] = useState<number[]>([]);
  const [lockedItemOrder, setLockedItemOrder] = useState<Record<number, number[]>>({});
  const [collapsedZones, setCollapsedZones] = useState<Set<number>>(new Set());

  const evalTime = sortMode === 'time' && !sortLocked ? Math.floor(nowMs / 5000) * 5000 : 0;

  const lockedMapRank = useMemo(() => {
    const m = new Map<number, number>();
    lockedMapOrder.forEach((id, i) => m.set(id, i));
    return m;
  }, [lockedMapOrder]);

  const zones = useMemo<ZoneBucket[]>(() => {
    const map = new Map<number, { zoneId: number; zoneNameTw: string; expansion: number; itemMap: Map<number, GatheringItemRecord>; aethSet: Set<string> }>();
    for (const it of items) {
      const seenMapsForItem = new Set<number>();
      for (const n of it.nodes) {
        if (seenMapsForItem.has(n.mapId)) continue;
        seenMapsForItem.add(n.mapId);
        if (!map.has(n.mapId)) {
          map.set(n.mapId, {
            zoneId: n.zoneId,
            zoneNameTw: n.zoneNameTw,
            expansion: n.mapExpansion || it.expansion,
            itemMap: new Map(),
            aethSet: new Set(),
          });
        }
        const entry = map.get(n.mapId)!;
        entry.itemMap.set(it.id, it);
        if (n.aetheryteTw) entry.aethSet.add(n.aetheryteTw);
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
      if (timeByItemId) {
        for (const it of rawItems) {
          const info = timeByItemId.get(it.id);
          if (!info) continue;
          if (!bestAnyTime || info.score < bestAnyTime.score) bestAnyTime = info;
          if (!checkedSet.has(it.id) && (!bestUncheckedTime || info.score < bestUncheckedTime.score)) {
            bestUncheckedTime = info;
          }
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
      return {
        mapId,
        zoneId: data.zoneId,
        zoneNameTw: data.zoneNameTw,
        expansion: data.expansion,
        items: zItems,
        uncheckedCount: zItems.filter((i) => !checkedSet.has(i.id)).length,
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
  }, [items, checkedSet, sortMode, sortLocked, lockedMapRank, lockedItemOrder, evalTime]);

  const handleToggleLock = () => {
    if (!sortLocked) {
      setLockedMapOrder(zones.map((z) => z.mapId));
      const snap: Record<number, number[]> = {};
      for (const z of zones) snap[z.mapId] = z.items.map((i) => i.id);
      setLockedItemOrder(snap);
      setSortLocked(true);
    } else {
      setSortLocked(false);
      setLockedMapOrder([]);
      setLockedItemOrder({});
    }
  };

  const handleSelectSortMode = (mode: 'expansion' | 'unchecked' | 'time') => {
    setSortMode(mode);
    setSortLocked(false);
    setLockedMapOrder([]);
    setLockedItemOrder({});
  };

  const toggleCollapse = (zoneId: number) => {
    setCollapsedZones((prev) => {
      const next = new Set(prev);
      if (next.has(zoneId)) next.delete(zoneId);
      else next.add(zoneId);
      return next;
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          共 <strong style={{ color: 'var(--text-primary)' }}>{zones.length}</strong> 張地圖・合併顯示採掘＋園藝點，飛一轉清晒成張圖最省傳送費！
        </p>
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
              未採最多優先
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
            title={sortLocked ? '解除排序鎖定，勾選後恢復自動重排' : '鎖定目前地圖與項目順序，避免勾選時跳位'}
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
          {zones.map((z) => {
            const collapsed = collapsedZones.has(z.mapId);
            const allDone = z.uncheckedCount === 0;
            const zoneItemIds = z.items.map((i) => i.id);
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
                    <MapPin className="h-4 w-4 shrink-0" style={{ color: allDone ? 'var(--accent-emerald)' : 'var(--accent-blue)' }} />
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {z.zoneNameTw}
                    </span>
                    <span className="ff-badge" style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-muted)' }}>
                      {EXP_LABELS[z.expansion] ?? `${z.expansion}.0`}
                    </span>
                    <span
                      className="ff-badge tabular-nums"
                      style={{
                        backgroundColor: allDone ? 'var(--accent-emerald-dim)' : 'var(--accent-gold-dim)',
                        color: allDone ? 'var(--accent-emerald)' : 'var(--accent-gold)',
                      }}
                    >
                      {allDone ? '✓ 本圖全清' : `未採 ${z.uncheckedCount} / ${z.items.length}`}
                    </span>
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
                          ? `採集中 剩 ${formatDuration(z.bestTime.seconds)}`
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

                  {!allDone && (
                    <button
                      type="button"
                      className="btn-surface px-2.5 py-1 text-xs"
                      onClick={() => onBulkSetItems(zoneItemIds, true)}
                    >
                      本圖全標已採
                    </button>
                  )}
                </div>

                {!collapsed && (
                  <div className="space-y-2 p-3">
                    {z.items.map((item) => (
                      <ItemRow
                        key={`${z.zoneId}-${item.id}`}
                        item={item}
                        checked={checkedSet.has(item.id)}
                        ownedFolkloreIds={ownedFolkloreIds}
                        sharedCredit={sharedItemCredit?.[String(item.id)] ?? null}
                        onSetSharedCredit={onSetSharedItemCredit}
                        copyChannel={copyChannel}
                        onToggle={onToggleItem}
                        onCopyText={onCopyText}
                        preferredZoneId={z.zoneId}
                      />
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
