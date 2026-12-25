import { useMemo, useState } from 'react';
import { Bell, BellOff, BookOpen, Clock, Copy, MapPin, Radio, Sparkles } from 'lucide-react';
import type { CopyChannel, GatheringItemRecord, GatheringJob, GatheringNodeInfo } from '../types';
import { formatDuration, formatEtWindows, formatLocalClock, getNodeWindowState } from '../utils/eorzeaTime';
import { ItemIcon } from './ItemRow';

interface TimedRadarViewProps {
  items: GatheringItemRecord[];
  nowMs: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  alarmNodeKeys: Set<string>;
  jobFilter: 'ALL' | GatheringJob;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  copyChannel?: CopyChannel;
  onToggleItem: (id: number, sourceJob?: 'MIN' | 'BTN') => void;
  onToggleAlarm: (nodeKey: string) => void;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
}

export interface TimedEntry {
  key: string;
  item: GatheringItemRecord;
  node: GatheringNodeInfo;
  window: ReturnType<typeof getNodeWindowState>;
  hasBook: boolean;
}

export function TimedRadarView({
  items,
  nowMs,
  checkedSet,
  ownedFolkloreIds,
  alarmNodeKeys,
  jobFilter,
  sharedItemCredit,
  copyChannel = '/e',
  onToggleItem,
  onToggleAlarm,
  onSetSharedItemCredit,
  onCopyText,
}: TimedRadarViewProps) {
  const [onlyUnchecked, setOnlyUnchecked] = useState(true);
  const [onlyOwnedFolklore, setOnlyOwnedFolklore] = useState(false);

  const { activeEntries, upcomingEntries } = useMemo(() => {
    const entries: TimedEntry[] = [];
    const seen = new Set<string>();

    for (const item of items) {
      if (onlyUnchecked && checkedSet.has(item.id)) continue;
      for (const node of item.nodes) {
        if (!node.spawns || node.spawns.length === 0) continue;
        const nodeIsMin = node.type === 0 || node.type === 1;
        if ((jobFilter === 'MIN' && !nodeIsMin) || (jobFilter === 'BTN' && nodeIsMin)) continue;
        const bookId = node.folkloreBookId ?? item.folkloreBookId;
        const hasBook = !bookId || ownedFolkloreIds.has(bookId);
        if (onlyOwnedFolklore && !hasBook) continue;

        const key = `${item.id}:${node.nodeId}`;
        if (seen.has(key)) continue;
        seen.add(key);

        const win = getNodeWindowState(node.spawns, node.duration, nowMs);
        entries.push({ key, item, node, window: win, hasBook });
      }
    }

    const active = entries
      .filter((e) => e.window.isActive)
      .sort((a, b) => (a.window.remainingRealSeconds ?? 0) - (b.window.remainingRealSeconds ?? 0));

    const upcoming = entries
      .filter((e) => !e.window.isActive)
      .sort((a, b) => a.window.secondsUntilNext - b.window.secondsUntilNext);

    return { activeEntries: active, upcomingEntries: upcoming };
  }, [items, nowMs, checkedSet, ownedFolkloreIds, jobFilter, onlyUnchecked, onlyOwnedFolklore]);

  return (
    <div className="space-y-4">
      {/* Radar toggles */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <label
            className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
            style={{
              borderColor: onlyUnchecked ? 'rgba(96, 165, 250, 0.45)' : 'var(--border-subtle)',
              backgroundColor: onlyUnchecked ? 'var(--accent-blue-dim)' : 'var(--bg-surface)',
              color: onlyUnchecked ? 'var(--accent-blue)' : 'var(--text-secondary)',
            }}
          >
            <input
              type="checkbox"
              className="ff-checkbox"
              checked={onlyUnchecked}
              onChange={(e) => setOnlyUnchecked(e.target.checked)}
            />
            <span>只顯示未採集</span>
          </label>

          <label
            className="ff-check-label ff-check-label-text rounded-lg border px-2.5 text-xs font-medium"
            style={{
              borderColor: onlyOwnedFolklore ? 'rgba(192, 132, 252, 0.45)' : 'var(--border-subtle)',
              backgroundColor: onlyOwnedFolklore ? 'var(--accent-purple-dim)' : 'var(--bg-surface)',
              color: onlyOwnedFolklore ? 'var(--accent-purple)' : 'var(--text-secondary)',
            }}
          >
            <input
              type="checkbox"
              className="ff-checkbox"
              checked={onlyOwnedFolklore}
              onChange={(e) => setOnlyOwnedFolklore(e.target.checked)}
            />
            <span>只看免書／已擁有傳承錄</span>
          </label>
        </div>

        <span className="tabular-nums text-xs" style={{ color: 'var(--text-muted)' }}>
          鈴鐺已設定 <strong style={{ color: 'var(--accent-gold)' }}>{alarmNodeKeys.size}</strong> 個提示（開分頁時於刷新前 60 秒及刷新瞬間響鈴）
        </span>
      </div>

      {/* Active Now */}
      <section className="ff-card p-3 sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <Radio className="h-4 w-4 animate-pulse" style={{ color: 'var(--accent-rose)' }} />
          <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            採集中（Active Now）
          </h2>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-rose-dim)', color: 'var(--accent-rose)' }}>
            {activeEntries.length}
          </span>
        </div>

        {activeEntries.length === 0 ? (
          <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            目前 ET 時段暫無符合條件的限時採集點出現。
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {activeEntries.map((entry) => (
              <RadarCard
                key={entry.key}
                entry={entry}
                checked={checkedSet.has(entry.item.id)}
                alarmed={alarmNodeKeys.has(entry.key)}
                sharedCredit={sharedItemCredit?.[String(entry.item.id)] ?? null}
                onSetSharedCredit={onSetSharedItemCredit}
                copyChannel={copyChannel}
                onToggleItem={onToggleItem}
                onToggleAlarm={onToggleAlarm}
                onCopyText={onCopyText}
              />
            ))}
          </div>
        )}
      </section>

      {/* Upcoming */}
      <section className="ff-card p-3 sm:p-4">
        <div className="mb-3 flex items-center gap-2">
          <Clock className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
          <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
            即將刷新（Upcoming）
          </h2>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
            {upcomingEntries.length}
          </span>
        </div>

        {upcomingEntries.length === 0 ? (
          <div className="py-6 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            沒有待刷新的限時採集點。
          </div>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {upcomingEntries.slice(0, 60).map((entry) => (
              <RadarCard
                key={entry.key}
                entry={entry}
                checked={checkedSet.has(entry.item.id)}
                alarmed={alarmNodeKeys.has(entry.key)}
                sharedCredit={sharedItemCredit?.[String(entry.item.id)] ?? null}
                onSetSharedCredit={onSetSharedItemCredit}
                copyChannel={copyChannel}
                onToggleItem={onToggleItem}
                onToggleAlarm={onToggleAlarm}
                onCopyText={onCopyText}
                deferred
              />
            ))}
          </div>
        )}
        {upcomingEntries.length > 60 && (
          <p className="mt-3 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            已顯示最近即將刷新的前 60 項（共 {upcomingEntries.length} 項），可配合搜尋或版本篩選縮小範圍。
          </p>
        )}
      </section>
    </div>
  );
}

function RadarCard({
  entry,
  checked,
  alarmed,
  sharedCredit = null,
  onSetSharedCredit,
  copyChannel = '/e',
  onToggleItem,
  onToggleAlarm,
  onCopyText,
  deferred = false,
}: {
  entry: TimedEntry;
  checked: boolean;
  alarmed: boolean;
  sharedCredit?: 'MIN' | 'BTN' | null;
  onSetSharedCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  copyChannel?: CopyChannel;
  onToggleItem: (id: number, sourceJob?: 'MIN' | 'BTN') => void;
  onToggleAlarm: (key: string) => void;
  onCopyText: (text: string, label: string) => void;
  deferred?: boolean;
}) {
  const { item, node, window: win, hasBook } = entry;
  const isMin = node.type === 0 || node.type === 1;
  const coordText = `${copyChannel} ${item.nameTw} ${node.zoneNameTw}${node.subAreaNameTw ? `・${node.subAreaNameTw}` : ''} (${node.x}, ${node.y})${node.aetheryteTw ? ` 傳送:${node.aetheryteTw}` : ''} ${formatEtWindows(node.spawns, node.duration)}`;

  return (
    <div
      className={`rounded-lg border p-3 ${deferred ? 'deferred-row' : ''}`}
      style={{
        backgroundColor: win.isActive ? 'rgba(251, 113, 133, 0.06)' : 'var(--bg-canvas)',
        borderColor: win.isActive ? 'rgba(251, 113, 133, 0.45)' : 'var(--border-subtle)',
      }}
    >
      <div className="flex items-start gap-2.5">
        <label className="ff-check-label -ml-2 -mt-1 shrink-0">
          <input
            type="checkbox"
            className={`ff-checkbox ${isMin ? 'ff-checkbox--gold' : ''}`}
            checked={checked}
            onChange={() => onToggleItem(item.id, isMin ? 'MIN' : 'BTN')}
            aria-label={`${item.nameTw} ${checked ? '已採集' : '未採集'}`}
          />
        </label>

        <ItemIcon src={item.icon} alt={item.nameTw} isMin={isMin} />

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`truncate font-semibold ${checked ? 'line-through opacity-60' : ''}`} style={{ color: 'var(--text-primary)' }}>
                  {item.nameTw}
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCopyText(item.nameTw, `名稱「${item.nameTw}」`);
                  }}
                  title="複製資源名稱"
                  aria-label={`複製 ${item.nameTw}`}
                  className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <Copy className="h-3 w-3" />
                </button>
                <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Lv.{item.level}
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-1">
                <span
                  className="ff-badge"
                  style={{
                    backgroundColor: isMin ? 'var(--accent-gold-dim)' : 'var(--accent-emerald-dim)',
                    color: isMin ? 'var(--accent-gold)' : 'var(--accent-emerald)',
                  }}
                >
                  {isMin ? '採掘' : '園藝'}
                </span>
                {item.isShared && item.countsForAchievement && (
                  <>
                    <span
                      className="ff-badge"
                      style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}
                      title="遊戲內採掘與園藝筆記會同時打勾，但成就只計入第一次採集該項的職業"
                    >
                      雙職共用・僅計首次職業
                    </span>
                    {checked && onSetSharedCredit && (
                      <span
                        className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: !sharedCredit ? 'var(--accent-amber)' : 'var(--border-subtle)',
                        }}
                      >
                        <span style={{ color: !sharedCredit ? 'var(--accent-amber)' : 'var(--text-muted)' }}>
                          成就歸屬：
                        </span>
                        <button
                          type="button"
                          aria-pressed={sharedCredit === 'MIN'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSetSharedCredit(item.id, 'MIN');
                          }}
                          className="cursor-pointer rounded px-1.5 py-0.5 font-semibold transition-colors"
                          style={{
                            backgroundColor: sharedCredit === 'MIN' ? 'var(--accent-gold-dim)' : 'transparent',
                            color: sharedCredit === 'MIN' ? 'var(--accent-gold)' : 'var(--text-muted)',
                          }}
                        >
                          採掘
                        </button>
                        <button
                          type="button"
                          aria-pressed={sharedCredit === 'BTN'}
                          onClick={(e) => {
                            e.stopPropagation();
                            onSetSharedCredit(item.id, 'BTN');
                          }}
                          className="cursor-pointer rounded px-1.5 py-0.5 font-semibold transition-colors"
                          style={{
                            backgroundColor: sharedCredit === 'BTN' ? 'var(--accent-emerald-dim)' : 'transparent',
                            color: sharedCredit === 'BTN' ? 'var(--accent-emerald)' : 'var(--text-muted)',
                          }}
                        >
                          園藝
                        </button>
                      </span>
                    )}
                  </>
                )}
                {node.ephemeral && (
                  <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                    <Sparkles className="h-3 w-3" /> 精選
                  </span>
                )}
                {(node.folkloreBookId || item.folkloreBookId) && (
                  <span
                    className="ff-badge"
                    style={{
                      backgroundColor: hasBook ? 'var(--accent-emerald-dim)' : 'var(--accent-purple-dim)',
                      color: hasBook ? 'var(--accent-emerald)' : 'var(--accent-purple)',
                    }}
                  >
                    <BookOpen className="h-3 w-3" />
                    {node.folkloreBookNameTw || item.folkloreBookNameTw || '傳承錄'}
                    {hasBook ? '' : ' (未購)'}
                  </span>
                )}
              </div>
            </div>

            <div className="shrink-0 text-right">
              {win.isActive ? (
                <>
                  <div className="tabular-nums text-sm font-extrabold" style={{ color: 'var(--accent-rose)' }}>
                    剩餘 {formatDuration(win.remainingRealSeconds ?? 0)}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    進行中
                  </div>
                </>
              ) : (
                <>
                  <div className="tabular-nums text-sm font-bold" style={{ color: 'var(--accent-amber)' }}>
                    {formatDuration(win.secondsUntilNext)}
                  </div>
                  <div className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    本地 {formatLocalClock(win.nextLocalTime)}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
            <div
              className="h-full rounded-full"
              style={{
                width: `${win.isActive ? 100 - win.progressPct : win.progressPct}%`,
                backgroundColor: win.isActive ? 'var(--accent-rose)' : 'var(--accent-blue)',
              }}
            />
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div style={{ color: 'var(--text-secondary)' }}>
              <div className="flex flex-wrap items-center gap-1">
                <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-blue)' }} />
                <span>{node.zoneNameTw}</span>
                {node.subAreaNameTw && <span style={{ color: 'var(--text-muted)' }}>・{node.subAreaNameTw}</span>}
                <span className="tabular-nums">({node.x}, {node.y})</span>
                {node.slot && <span style={{ color: 'var(--text-muted)' }}>欄{node.slot}</span>}
              </div>
              <div className="tabular-nums mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {node.aetheryteTw ? `傳送：${node.aetheryteTw} ・ ` : ''}
                {formatEtWindows(node.spawns, node.duration)}
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                className="btn-surface px-2 py-1"
                onClick={() => onToggleAlarm(entry.key)}
                title={alarmed ? '關閉提示音' : '開啟刷新前提示音'}
                style={{
                  borderColor: alarmed ? 'var(--accent-gold)' : 'var(--border-subtle)',
                  backgroundColor: alarmed ? 'var(--accent-gold-dim)' : 'var(--bg-elevated)',
                  color: alarmed ? 'var(--accent-gold)' : 'var(--text-secondary)',
                }}
              >
                {alarmed ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
              </button>
              <button
                type="button"
                className="btn-surface px-2 py-1"
                onClick={() => onCopyText(coordText, `${item.nameTw} 座標 (${copyChannel})`)}
                title="複製座標"
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
