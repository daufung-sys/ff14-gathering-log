import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronDown, ChevronUp, Clock, EyeOff, Fish, Leaf, Pickaxe, Sparkles, Trophy } from 'lucide-react';
import type {
  CopyChannel,
  FishingDataset,
  FishingSpotRecord,
  FolkloreBookRecord,
  GatheringItemRecord,
  GatheringJob,
  JobTargetMeta,
  MapModalRequest,
} from '../types';
import { ItemRow } from './ItemRow';
import { FishFastPathSubView } from './FishingView';

interface FastPathViewProps {
  items: GatheringItemRecord[];
  folkloreBooks: FolkloreBookRecord[];
  targets: Record<'MIN' | 'BTN', JobTargetMeta>;
  fishingDataset: FishingDataset;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  fshCount: number;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  copyChannel?: CopyChannel;
  friendUncheckedOnlySet?: Set<number> | null;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  forcedJob?: GatheringJob | null;
  onSelectJob?: (job: GatheringJob) => void;
  onToggleItem: (id: number, sourceJob?: 'MIN' | 'BTN') => void;
  onToggleFolkloreBook: (bookId: number) => void;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
}

export function FastPathView({
  items,
  folkloreBooks,
  targets,
  fishingDataset,
  spotById,
  nowMs,
  fshCount,
  checkedSet,
  ownedFolkloreIds,
  copyChannel = '/e',
  friendUncheckedOnlySet = null,
  sharedItemCredit,
  forcedJob,
  onSelectJob,
  onToggleItem,
  onToggleFolkloreBook,
  onSetSharedItemCredit,
  onCopyText,
  onOpenMap,
}: FastPathViewProps) {
  const [selectedJob, setSelectedJob] = useState<GatheringJob>(forcedJob ?? 'MIN');
  const [openTier, setOpenTier] = useState<Record<number, boolean>>({ 1: true, 2: true, 3: false, 4: false });

  useEffect(() => {
    if (forcedJob) setSelectedJob(forcedJob);
  }, [forcedJob]);

  const job: 'MIN' | 'BTN' = selectedJob === 'BTN' ? 'BTN' : 'MIN';
  const meta = targets[job];

  const jobItems = useMemo(
    () =>
      items.filter((it) => {
        if (!it.countsForAchievement || !it.jobs.includes(job)) return false;
        if (it.isShared && checkedSet.has(it.id)) {
          const credit = sharedItemCredit?.[String(it.id)];
          if (credit && credit !== job) return false;
        }
        return true;
      }),
    [items, job, checkedSet, sharedItemCredit]
  );

  const isCountedForJob = (it: GatheringItemRecord) =>
    checkedSet.has(it.id) && (!it.isShared || sharedItemCredit?.[String(it.id)] === job);

  const checkedCount = jobItems.filter(isCountedForJob).length;
  const gapVII = Math.max(0, meta.vii - checkedCount);

  const tiers = useMemo(() => {
    const byTier = (t: 1 | 2 | 3 | 4) => jobItems.filter((i) => i.tier === t);
    const t1 = byTier(1);
    const t2 = byTier(2);
    const t3 = byTier(3);
    const t4 = byTier(4);
    return { t1, t2, t3, t4 };
  }, [jobItems]);

  const uncheck = (arr: GatheringItemRecord[]) => arr.filter((i) => !checkedSet.has(i.id));
  const t1u = uncheck(tiers.t1);
  const t2u = uncheck(tiers.t2);
  const t3u = uncheck(tiers.t3);
  const t4u = uncheck(tiers.t4);
  const t4OwnedUnchecked = t4u.filter((i) => i.folkloreBookId && ownedFolkloreIds.has(i.folkloreBookId));

  const coopMode = Boolean(friendUncheckedOnlySet);
  const filterMutual = (arr: GatheringItemRecord[]) =>
    friendUncheckedOnlySet ? arr.filter((i) => !friendUncheckedOnlySet.has(i.id)) : arr;
  const t1Display = filterMutual(t1u);
  const t2Display = filterMutual(t2u);
  const t3Display = filterMutual(t3u);
  const t4Display = filterMutual(t4u);
  const t4OwnedDisplay = t4Display.filter((i) => i.folkloreBookId && ownedFolkloreIds.has(i.folkloreBookId));

  // Unowned folklore books ranked by how many unchecked exclusive items they unlock
  const unownedBookRanking = useMemo(() => {
    return folkloreBooks
      .filter((b) => b.job === job && !ownedFolkloreIds.has(b.id))
      .map((b) => {
        const uncheckedItems = b.itemIds.filter((id) => !checkedSet.has(id));
        return { book: b, unlockCount: uncheckedItems.length, totalCount: b.itemIds.length };
      })
      .filter((x) => x.totalCount > 0)
      .sort((a, b) => b.unlockCount - a.unlockCount || a.book.expansion - b.book.expansion);
  }, [folkloreBooks, job, ownedFolkloreIds, checkedSet]);

  const easyPool = t1u.length + t2u.length;
  const noBookPool = easyPool + t3u.length;

  return (
    <div className="space-y-4">
      {/* Job switcher */}
      <div className="flex flex-wrap items-center gap-2">
        {(['MIN', 'BTN', 'FSH'] as const).map((j) => {
          const active = selectedJob === j;
          const accent =
            j === 'MIN'
              ? 'var(--accent-gold)'
              : j === 'BTN'
                ? 'var(--accent-emerald)'
                : 'var(--accent-sky)';
          const accentDim =
            j === 'MIN'
              ? 'var(--accent-gold-dim)'
              : j === 'BTN'
                ? 'var(--accent-emerald-dim)'
                : 'var(--accent-sky-dim)';
          const label =
            j === 'FSH'
              ? `${fishingDataset.meta.targets.labelVII}（目標 ${fishingDataset.meta.targets.vii}）`
              : `${targets[j].labelVII}（目標 ${targets[j].vii}）`;
          return (
            <button
              key={j}
              type="button"
              onClick={() => {
                setSelectedJob(j);
                if (forcedJob && forcedJob !== j) onSelectJob?.(j);
              }}
              className="btn-surface cursor-pointer font-semibold"
              style={{
                borderColor: active ? accent : 'var(--border-subtle)',
                backgroundColor: active ? accentDim : 'var(--bg-surface)',
                color: active ? accent : 'var(--text-secondary)',
              }}
            >
              {j === 'MIN' ? (
                <Pickaxe className="h-4 w-4" />
              ) : j === 'BTN' ? (
                <Leaf className="h-4 w-4" />
              ) : (
                <Fish className="h-4 w-4" />
              )}
              {label}
            </button>
          );
        })}
      </div>

      {selectedJob === 'FSH' ? (
        <FishFastPathSubView
          dataset={fishingDataset}
          spotById={spotById}
          nowMs={nowMs}
          fshCount={fshCount}
          checkedSet={checkedSet}
          ownedFolkloreIds={ownedFolkloreIds}
          copyChannel={copyChannel}
          friendUncheckedOnlySet={friendUncheckedOnlySet}
          onToggleItem={(id) => onToggleItem(id)}
          onToggleFolkloreBook={onToggleFolkloreBook}
          onCopyText={onCopyText}
          onOpenMap={onOpenMap}
        />
      ) : (
      <>
      {/* Recommendation Summary */}
      <div
        className="ff-card p-4"
        style={{
          borderColor: gapVII === 0 ? 'rgba(52, 211, 153, 0.5)' : 'var(--border-strong)',
          background:
            gapVII === 0
              ? 'linear-gradient(135deg, rgba(52, 211, 153, 0.12), var(--bg-surface))'
              : 'linear-gradient(135deg, rgba(229, 184, 75, 0.08), var(--bg-surface))',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {gapVII === 0 ? (
                <>
                  <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--accent-emerald)' }} />
                  恭喜！你已經達成「{meta.labelVII}」({checkedCount} / {meta.vii})
                </>
              ) : (
                <>
                  <Trophy className="h-5 w-5" style={{ color: 'var(--accent-gold)' }} />
                  距離「{meta.labelVII}」仲差 <span className="tabular-nums" style={{ color: 'var(--accent-gold)' }}>{gapVII}</span> 種！
                </>
              )}
            </div>
            <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
              {gapVII === 0 ? (
                <>可以順手衝擊下一階「{meta.labelVIII}」（仲差 {Math.max(0, meta.viii - checkedCount)} 種）。</>
              ) : easyPool >= gapVII ? (
                <>
                  好消息！只需清晒 <strong>Tier 1 普通點（{t1u.length}）＋ Tier 2 隱藏（{t2u.length}）</strong> 就已經夠達標，完全唔需要等限時點或買傳承錄！
                </>
              ) : noBookPool >= gapVII ? (
                <>
                  清晒免傳承錄項目（普通 {t1u.length} ＋ 隱藏 {t2u.length} ＋ 免書限時 {t3u.length} ＝ <strong>{noBookPool}</strong> 種）就可以達成筆記7，仲可以搭配你已擁有嘅傳承錄（{t4OwnedUnchecked.length} 種未採）更快收工！
                </>
              ) : (
                <>
                  目前免傳承錄剩餘 {noBookPool} 種，需再搭配至少 <strong>{gapVII - noBookPool}</strong> 種傳承錄素材方可達成 {meta.labelVII}。
                </>
              )}
            </p>
          </div>

          <div className="tabular-nums text-right text-xs" style={{ color: 'var(--text-muted)' }}>
            <div>T1 普通：{tiers.t1.filter(isCountedForJob).length}/{tiers.t1.length}</div>
            <div>T2 隱藏：{tiers.t2.filter(isCountedForJob).length}/{tiers.t2.length}</div>
            <div>T3 免書限時：{tiers.t3.filter(isCountedForJob).length}/{tiers.t3.length}</div>
            <div>T4 傳承錄：{tiers.t4.filter(isCountedForJob).length}/{tiers.t4.length}</div>
          </div>
        </div>
      </div>

      {/* Tier Buckets */}
      <TierSection
        tier={1}
        title="Tier 1：普通採集點（隨時可採、零門檻）"
        badgeColor="var(--accent-emerald)"
        badgeBg="var(--accent-emerald-dim)"
        icon={<Sparkles className="h-4 w-4" />}
        total={tiers.t1.length}
        unchecked={t1Display}
        coopMode={coopMode}
        open={openTier[1]}
        onToggleOpen={() => setOpenTier((p) => ({ ...p, 1: !p[1] }))}
        checkedSet={checkedSet}
        ownedFolkloreIds={ownedFolkloreIds}
        sharedItemCredit={sharedItemCredit}
        onSetSharedItemCredit={onSetSharedItemCredit}
        copyChannel={copyChannel}
        onToggleItem={(id) => onToggleItem(id, job)}
        onCopyText={onCopyText}
        onOpenMap={onOpenMap}
      />

      <TierSection
        tier={2}
        title="Tier 2：隱藏素材（隨時可採、需開技能或撞機率）"
        badgeColor="var(--accent-amber)"
        badgeBg="var(--accent-amber-dim)"
        icon={<EyeOff className="h-4 w-4" />}
        total={tiers.t2.length}
        unchecked={t2Display}
        coopMode={coopMode}
        open={openTier[2]}
        onToggleOpen={() => setOpenTier((p) => ({ ...p, 2: !p[2] }))}
        checkedSet={checkedSet}
        ownedFolkloreIds={ownedFolkloreIds}
        sharedItemCredit={sharedItemCredit}
        onSetSharedItemCredit={onSetSharedItemCredit}
        copyChannel={copyChannel}
        onToggleItem={(id) => onToggleItem(id, job)}
        onCopyText={onCopyText}
        onOpenMap={onOpenMap}
      />

      <TierSection
        tier={3}
        title="Tier 3：免傳承錄限時點（只需等 ET 刷新）"
        badgeColor="var(--accent-blue)"
        badgeBg="var(--accent-blue-dim)"
        icon={<Clock className="h-4 w-4" />}
        total={tiers.t3.length}
        unchecked={t3Display}
        coopMode={coopMode}
        open={openTier[3]}
        onToggleOpen={() => setOpenTier((p) => ({ ...p, 3: !p[3] }))}
        checkedSet={checkedSet}
        ownedFolkloreIds={ownedFolkloreIds}
        sharedItemCredit={sharedItemCredit}
        onSetSharedItemCredit={onSetSharedItemCredit}
        copyChannel={copyChannel}
        onToggleItem={(id) => onToggleItem(id, job)}
        onCopyText={onCopyText}
        onOpenMap={onOpenMap}
      />

      {/* Tier 4 + Unowned Folklore CP Ranking */}
      <section className="ff-card overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenTier((p) => ({ ...p, 4: !p[4] }))}
          className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left"
          style={{ backgroundColor: 'var(--bg-elevated)' }}
          aria-expanded={openTier[4]}
        >
          <div className="flex flex-wrap items-center gap-2">
            <span style={{ color: 'var(--accent-purple)' }}><BookOpen className="h-4 w-4" /></span>
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              Tier 4：傳承錄限時點（含未購傳承錄 CP 值排行）
            </span>
            <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-purple-dim)', color: 'var(--accent-purple)' }}>
              {coopMode
                ? `共同未採 ${t4Display.length} / ${tiers.t4.length}（已購書可採 ${t4OwnedDisplay.length}）`
                : `剩餘 ${t4u.length} / ${tiers.t4.length}（已購書可採 ${t4OwnedUnchecked.length}）`}
            </span>
          </div>
          {openTier[4] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>

        {openTier[4] && (
          <div className="space-y-4 p-4">
            {/* Unowned Folklore Ranking */}
            {unownedBookRanking.length > 0 && (
              <div>
                <h3 className="mb-2 text-xs font-bold tracking-wide" style={{ color: 'var(--accent-purple)' }}>
                  未購傳承錄 CP 值排行（解鎖最多你未採過的新素材排最前）
                </h3>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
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
                          {book.expansion}.0 ・ 可解鎖 <strong style={{ color: 'var(--accent-gold)' }}>{unlockCount}</strong> 種未採（共 {totalCount}）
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
              </div>
            )}

            {/* Owned Folklore Unchecked Items */}
            <div>
              <h3 className="mb-2 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                {coopMode
                  ? `兩人共同未採集之傳承錄素材（${t4Display.length} 項）`
                  : `所有未採集之傳承錄素材（${t4Display.length} 項）`}
              </h3>
              {t4Display.length === 0 ? (
                <div className="py-4 text-center text-xs" style={{ color: coopMode ? 'var(--text-muted)' : 'var(--accent-emerald)' }}>
                  {coopMode ? '沒有兩人共同未採的項目。' : '✓ 全部傳承錄素材都已採集完成！'}
                </div>
              ) : (
                <div className="space-y-2">
                  {[...t4Display]
                    .sort((a, b) => {
                      const aOwned = a.folkloreBookId && ownedFolkloreIds.has(a.folkloreBookId) ? 0 : 1;
                      const bOwned = b.folkloreBookId && ownedFolkloreIds.has(b.folkloreBookId) ? 0 : 1;
                      if (aOwned !== bOwned) return aOwned - bOwned;
                      return a.level - b.level;
                    })
                    .map((item) => (
                      <ItemRow
                        key={item.id}
                        item={item}
                        checked={checkedSet.has(item.id)}
                        ownedFolkloreIds={ownedFolkloreIds}
                        sharedCredit={sharedItemCredit?.[String(item.id)] ?? null}
                        onSetSharedCredit={onSetSharedItemCredit}
                        copyChannel={copyChannel}
                        onToggle={(id) => onToggleItem(id, job)}
                        onCopyText={onCopyText}
                        onOpenMap={onOpenMap}
                      />
                    ))}
                </div>
              )}
            </div>
          </div>
        )}
      </section>
      </>
      )}
    </div>
  );
}

function TierSection({
  title,
  badgeColor,
  badgeBg,
  icon,
  total,
  unchecked,
  coopMode = false,
  open,
  onToggleOpen,
  checkedSet,
  ownedFolkloreIds,
  sharedItemCredit,
  onSetSharedItemCredit,
  copyChannel = '/e',
  onToggleItem,
  onCopyText,
  onOpenMap,
}: {
  tier: number;
  title: string;
  badgeColor: string;
  badgeBg: string;
  icon: React.ReactNode;
  total: number;
  unchecked: GatheringItemRecord[];
  coopMode?: boolean;
  open: boolean;
  onToggleOpen: () => void;
  checkedSet: Set<number>;
  ownedFolkloreIds: Set<number>;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  onSetSharedItemCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  copyChannel?: CopyChannel;
  onToggleItem: (id: number) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
}) {
  return (
    <section className="ff-card overflow-hidden">
      <button
        type="button"
        onClick={onToggleOpen}
        className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 py-3 text-left"
        style={{ backgroundColor: 'var(--bg-elevated)' }}
        aria-expanded={open}
      >
        <div className="flex flex-wrap items-center gap-2">
          <span style={{ color: badgeColor }}>{icon}</span>
          <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
            {title}
          </span>
          <span className="ff-badge tabular-nums" style={{ backgroundColor: badgeBg, color: badgeColor }}>
            {coopMode
              ? unchecked.length === 0
                ? '共同未採 0'
                : `共同未採 ${unchecked.length} / ${total}`
              : unchecked.length === 0
                ? `✓ 全清 (${total})`
                : `剩餘 ${unchecked.length} / ${total}`}
          </span>
        </div>
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
      </button>

      {open && (
        <div className="space-y-2 p-3">
          {unchecked.length === 0 ? (
            <div className="py-4 text-center text-xs" style={{ color: coopMode ? 'var(--text-muted)' : 'var(--accent-emerald)' }}>
              {coopMode ? '沒有兩人共同未採的項目。' : '✓ 此分級已全部採集完成！'}
            </div>
          ) : (
            unchecked.map((item) => (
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
            ))
          )}
        </div>
      )}
    </section>
  );
}
