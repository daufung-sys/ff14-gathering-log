import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CheckCircle2, Fish, Leaf, Pickaxe } from 'lucide-react';
import type {
  CopyChannel,
  FishingDataset,
  FishingSpotRecord,
  FishKindFilter,
  FishRecord,
  GatheringItemRecord,
  GatheringJob,
  MapModalRequest,
  NotebookPageRecord,
} from '../types';
import { ItemRow } from './ItemRow';
import { SpotLogSubView } from './FishingView';

interface NotebookViewProps {
  pages: NotebookPageRecord[];
  itemById: Map<number, GatheringItemRecord>;
  fishingDataset: FishingDataset;
  fishById: Map<number, FishRecord>;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  subType: number;
  onChangeSubType: (subType: number) => void;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  achievementOnly: boolean;
  expansions: number[];
  search: string;
  fishKindFilters: FishKindFilter[];
  fishMatchesFilters: (f: FishRecord) => boolean;
  copyChannel?: CopyChannel;
  friendUncheckedOnlySet?: Set<number> | null;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  forcedJob?: GatheringJob | null;
  onSelectJob?: (job: GatheringJob) => void;
  onToggleItem: (id: number, sourceJob?: 'MIN' | 'BTN') => void;
  onBulkSetItems: (ids: number[], checked: boolean, sourceJob?: 'MIN' | 'BTN') => void;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
}

const SUBTYPES: Array<{ subType: number; job: GatheringJob; label: string }> = [
  { subType: 0, job: 'MIN', label: '採掘' },
  { subType: 1, job: 'MIN', label: '碎石' },
  { subType: 2, job: 'BTN', label: '採伐' },
  { subType: 3, job: 'BTN', label: '割草' },
  { subType: 4, job: 'FSH', label: '釣魚・刺魚' },
];

const LEVEL_BRACKET_STARTS = Array.from({ length: 20 }, (_, i) => i * 5 + 1);

export function NotebookView({
  pages,
  itemById,
  fishingDataset,
  fishById,
  spotById,
  nowMs,
  subType,
  onChangeSubType,
  checkedSet,
  ownedFolkloreIds,
  achievementOnly,
  expansions,
  search,
  fishKindFilters,
  fishMatchesFilters,
  copyChannel = '/e',
  friendUncheckedOnlySet = null,
  sharedItemCredit,
  forcedJob,
  onSelectJob,
  onToggleItem,
  onBulkSetItems,
  onSetSharedItemCredit,
  onCopyText,
  onOpenMap,
}: NotebookViewProps) {
  const [selectedPageId, setSelectedPageId] = useState<number | null>(null);
  const pageCheckRef = useRef<HTMLInputElement>(null);

  const query = search.trim().toLowerCase();

  const matchesNotebookFilters = (it: GatheringItemRecord): boolean => {
    if (achievementOnly && !it.countsForAchievement) return false;
    if (friendUncheckedOnlySet && (checkedSet.has(it.id) || friendUncheckedOnlySet.has(it.id))) return false;
    if (expansions.length > 0 && !expansions.includes(it.expansion)) return false;
    if (query) {
      const hay = `${it.nameTw} ${it.nameEn} ${it.nameJa} ${it.folkloreBookNameTw ?? ''} ${it.nodes
        .map((n) => `${n.zoneNameTw} ${n.subAreaNameTw ?? ''} ${n.aetheryteTw ?? ''}`)
        .join(' ')}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  };

  const globalSearchMatches = useMemo(() => {
    if (!query) return [];
    const out: GatheringItemRecord[] = [];
    for (const it of itemById.values()) {
      if (matchesNotebookFilters(it)) out.push(it);
    }
    return out.sort((a, b) => a.level - b.level || a.id - b.id);
  }, [itemById, achievementOnly, expansions, query, checkedSet, friendUncheckedOnlySet]);

  const subtypePages = useMemo(() => {
    return pages.filter((p) => p.subType === subType);
  }, [pages, subType]);

  const activePage = useMemo(() => {
    if (subtypePages.length === 0) return null;
    const found = subtypePages.find((p) => p.id === selectedPageId);
    return found ?? subtypePages[0];
  }, [subtypePages, selectedPageId]);

  const getVisibleItemsForPage = (page: NotebookPageRecord): GatheringItemRecord[] => {
    const out: GatheringItemRecord[] = [];
    for (const id of page.itemIds) {
      const it = itemById.get(id);
      if (!it || !matchesNotebookFilters(it)) continue;
      out.push(it);
    }
    return out;
  };

  const activeItems = useMemo(() => {
    if (!activePage) return [];
    return getVisibleItemsForPage(activePage);
  }, [activePage, itemById, achievementOnly, expansions, query, checkedSet, friendUncheckedOnlySet]);

  const activeAchieveIds = useMemo(
    () => activeItems.filter((it) => it.countsForAchievement).map((it) => it.id),
    [activeItems]
  );

  const pageTargetIds = activeAchieveIds.length > 0 ? activeAchieveIds : activeItems.map((it) => it.id);
  const checkedOnPageCount = pageTargetIds.filter((id) => checkedSet.has(id)).length;
  const allCheckedOnPage = pageTargetIds.length > 0 && checkedOnPageCount === pageTargetIds.length;
  const someCheckedOnPage = checkedOnPageCount > 0 && checkedOnPageCount < pageTargetIds.length;

  useEffect(() => {
    if (pageCheckRef.current) {
      pageCheckRef.current.indeterminate = someCheckedOnPage;
    }
  }, [someCheckedOnPage]);

  const normalPages = subtypePages.filter((p) => !p.isFolklorePage);
  const normalPageByStart = useMemo(
    () => new Map(normalPages.map((p) => [p.startLevel, p])),
    [normalPages]
  );
  const folklorePages = subtypePages.filter((p) => p.isFolklorePage);

  return (
    <div className="space-y-4">
      {/* Subtype selector matching in-game tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {SUBTYPES.map((st) => {
            const active = subType === st.subType;
            const accent =
              st.job === 'MIN'
                ? 'var(--accent-gold)'
                : st.job === 'BTN'
                  ? 'var(--accent-emerald)'
                  : 'var(--accent-sky)';
            const accentDim =
              st.job === 'MIN'
                ? 'var(--accent-gold-dim)'
                : st.job === 'BTN'
                  ? 'var(--accent-emerald-dim)'
                  : 'var(--accent-sky-dim)';
            return (
              <button
                key={st.subType}
                type="button"
                onClick={() => {
                  onChangeSubType(st.subType);
                  setSelectedPageId(null);
                  if (forcedJob && forcedJob !== st.job) onSelectJob?.(st.job);
                }}
                className="btn-surface cursor-pointer font-semibold"
                style={{
                  borderColor: active ? accent : 'var(--border-subtle)',
                  backgroundColor: active ? accentDim : 'var(--bg-surface)',
                  color: active ? accent : 'var(--text-secondary)',
                }}
              >
                {st.job === 'MIN' ? (
                  <Pickaxe className="h-4 w-4" />
                ) : st.job === 'BTN' ? (
                  <Leaf className="h-4 w-4" />
                ) : (
                  <Fish className="h-4 w-4" />
                )}
                {st.label}
              </button>
            );
          })}
        </div>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          {subType === 4
            ? `一般釣魚 ${fishingDataset.meta.counts.rod}（含出海 ${fishingDataset.meta.counts.ocean}）＋ 刺魚 ${fishingDataset.meta.counts.spear} ＝ 共 ${fishingDataset.meta.counts.total} 種`
            : '與遊戲內採集筆記分頁順序一致・可使用左側快速切換與「整頁全選」同步進度'}
        </p>
      </div>

      {subType === 4 ? (
        <SpotLogSubView
          dataset={fishingDataset}
          fishById={fishById}
          spotById={spotById}
          nowMs={nowMs}
          checkedSet={checkedSet}
          ownedFolkloreIds={ownedFolkloreIds}
          copyChannel={copyChannel}
          query={query}
          kindFilters={fishKindFilters}
          fishMatchesFilters={fishMatchesFilters}
          onToggleItem={(id) => onToggleItem(id)}
          onBulkSetItems={(ids, checked) => onBulkSetItems(ids, checked)}
          onCopyText={onCopyText}
          onOpenMap={onOpenMap}
        />
      ) : query ? (
        <section className="ff-card p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              跨分頁搜尋結果（符合 {globalSearchMatches.length} 項）
            </h2>
          </div>
          {globalSearchMatches.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              找不到符合「{search.trim()}」的素材。
            </div>
          ) : (
            <div className="space-y-2">
              {globalSearchMatches.map((item) => (
                <ItemRow
                  key={item.id}
                  item={item}
                  checked={checkedSet.has(item.id)}
                  ownedFolkloreIds={ownedFolkloreIds}
                  sharedCredit={sharedItemCredit?.[String(item.id)] ?? null}
                  onSetSharedCredit={onSetSharedItemCredit}
                  copyChannel={copyChannel}
                  onToggle={onToggleItem}
                  onCopyText={onCopyText}
                  onOpenMap={onOpenMap}
                />
              ))}
            </div>
          )}
        </section>
      ) : (
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        {/* Page Sidebar */}
        <aside className="ff-card flex max-h-[340px] flex-col gap-3 overflow-y-auto p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-140px)]">
          <div>
            <div className="mb-1.5 text-[11px] font-bold tracking-wider uppercase" style={{ color: 'var(--text-muted)' }}>
              等級筆記分頁
            </div>
            <div className="grid grid-cols-2 gap-1.5 lg:grid-cols-1">
              {LEVEL_BRACKET_STARTS.map((start) => {
                const p = normalPageByStart.get(start);
                if (!p) {
                  const label = `Lv.${start}–${start + 4}`;
                  return (
                    <button
                      key={`empty-${subType}-${start}`}
                      type="button"
                      disabled
                      aria-disabled="true"
                      className="flex w-full cursor-not-allowed items-center justify-between gap-2 rounded-lg border border-dashed px-2.5 py-2 text-left text-xs opacity-45"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'transparent',
                        color: 'var(--text-muted)',
                      }}
                      title={`遊戲內無 ${label} 採集項目`}
                    >
                      <span className="truncate font-medium">{label}</span>
                      <span className="shrink-0 text-[11px]">無</span>
                    </button>
                  );
                }
                return (
                  <PageNavButton
                    key={p.id}
                    page={p}
                    active={activePage?.id === p.id}
                    itemById={itemById}
                    checkedSet={checkedSet}
                    onSelect={() => setSelectedPageId(p.id)}
                  />
                );
              })}
            </div>
          </div>

          {folklorePages.length > 0 && (
            <div className="border-t pt-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="mb-1.5 flex items-center gap-1 text-[11px] font-bold tracking-wider uppercase" style={{ color: 'var(--accent-purple)' }}>
                <BookOpen className="h-3.5 w-3.5" /> 傳承錄分頁
              </div>
              <div className="grid grid-cols-1 gap-1.5">
                {folklorePages.map((p) => (
                  <PageNavButton
                    key={p.id}
                    page={p}
                    active={activePage?.id === p.id}
                    itemById={itemById}
                    checkedSet={checkedSet}
                    owned={p.folkloreBookId ? ownedFolkloreIds.has(p.folkloreBookId) : false}
                    onSelect={() => setSelectedPageId(p.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* Selected Page Items */}
        <section className="ff-card p-3 sm:p-4">
          {activePage ? (
            <>
              <div
                className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <h2 className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    <span>{activePage.subTypeLabel}</span>
                    <span style={{ color: 'var(--text-muted)' }}>／</span>
                    <span>{activePage.label}</span>
                  </h2>
                  <p className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    本頁顯示 {activeItems.length} 項・已採集 {checkedOnPageCount} / {pageTargetIds.length}{' '}
                    {activeAchieveIds.length > 0 ? '項成就素材' : '項'}
                  </p>
                </div>

                {pageTargetIds.length > 0 && (
                  <label
                    className="ff-check-label ff-check-label-text rounded-lg border px-3 text-xs font-semibold"
                    style={{
                      borderColor: allCheckedOnPage ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-strong)',
                      backgroundColor: allCheckedOnPage ? 'var(--accent-emerald-dim)' : 'var(--bg-elevated)',
                      color: allCheckedOnPage ? 'var(--accent-emerald)' : 'var(--text-primary)',
                    }}
                  >
                    <input
                      ref={pageCheckRef}
                      type="checkbox"
                      className={`ff-checkbox ${activePage.job === 'MIN' ? 'ff-checkbox--gold' : ''}`}
                      checked={allCheckedOnPage}
                      onChange={() => onBulkSetItems(pageTargetIds, !allCheckedOnPage, activePage.job === 'BTN' ? 'BTN' : 'MIN')}
                    />
                    <span>{allCheckedOnPage ? '取消整頁勾選' : '整頁全選（標記已採）'}</span>
                  </label>
                )}
              </div>

              {activeItems.length === 0 ? (
                <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                  此分頁目前沒有符合篩選條件的素材。
                </div>
              ) : (
                <div className="space-y-2">
                  {activeItems.map((item) => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      checked={checkedSet.has(item.id)}
                      ownedFolkloreIds={ownedFolkloreIds}
                      sharedCredit={sharedItemCredit?.[String(item.id)] ?? null}
                      onSetSharedCredit={onSetSharedItemCredit}
                      copyChannel={copyChannel}
                      onToggle={(id) => onToggleItem(id, activePage.job === 'BTN' ? 'BTN' : 'MIN')}
                      onCopyText={onCopyText}
                      onOpenMap={onOpenMap}
                      deferred={false}
                    />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              請選擇分頁
            </div>
          )}
        </section>
      </div>
      )}
    </div>
  );
}

function PageNavButton({
  page,
  active,
  itemById,
  checkedSet,
  owned,
  onSelect,
}: {
  page: NotebookPageRecord;
  active: boolean;
  itemById: Map<number, GatheringItemRecord>;
  checkedSet: Set<number>;
  owned?: boolean;
  onSelect: () => void;
}) {
  const achieveItems = page.itemIds
    .map((id) => itemById.get(id))
    .filter((it): it is GatheringItemRecord => Boolean(it && it.countsForAchievement));
  const doneCount = achieveItems.filter((it) => checkedSet.has(it.id)).length;
  const totalCount = achieveItems.length;
  const complete = totalCount > 0 && doneCount === totalCount;

  return (
    <button
      type="button"
      onClick={onSelect}
      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors"
      style={{
        borderColor: active ? 'var(--accent-gold)' : 'transparent',
        backgroundColor: active ? 'var(--accent-gold-dim)' : 'var(--bg-canvas)',
        color: active ? 'var(--accent-gold)' : 'var(--text-primary)',
      }}
    >
      <span className="truncate font-medium">
        {page.label}
        {owned && <span className="ml-1 text-[10px]" style={{ color: 'var(--accent-emerald)' }}>✓</span>}
      </span>
      <span
        className="tabular-nums flex shrink-0 items-center gap-1 text-[11px] font-semibold"
        style={{ color: complete ? 'var(--accent-emerald)' : 'var(--text-muted)' }}
      >
        {complete && <CheckCircle2 className="h-3.5 w-3.5" />}
        {doneCount}/{totalCount}
      </span>
    </button>
  );
}
