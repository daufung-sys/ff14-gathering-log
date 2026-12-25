import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenCheck, Clock, Fish, Map as MapIcon, Sparkles } from 'lucide-react';
import rawData from './data/gathering-data.json';
import rawFishingData from './data/fishing-data.json';
import type { ActiveTab, FilterState, FishingDataset, GatheringDataset, GatheringJob, UserProgressState } from './types';
import { getEorzeaTime, getNodeWindowState } from './utils/eorzeaTime';
import { createEmptyState, loadProgress, saveProgress } from './utils/storage';
import { playAlarmChime } from './utils/audio';
import { HeaderDashboard } from './components/HeaderDashboard';
import { FilterBar } from './components/FilterBar';
import { NotebookView } from './components/NotebookView';
import { ZoneSweepView } from './components/ZoneSweepView';
import { TimedRadarView } from './components/TimedRadarView';
import { FastPathView } from './components/FastPathView';
import { FishingView } from './components/FishingView';
import { FolkloreModal } from './components/FolkloreModal';
import { BackupModal } from './components/BackupModal';
import { Toast } from './components/Toast';

const dataset = rawData as unknown as GatheringDataset;
const fishingDataset = rawFishingData as unknown as FishingDataset;
const allFolkloreBooks = [...dataset.folkloreBooks, ...fishingDataset.folkloreBooks];

const TABS: Array<{ id: ActiveTab; label: string; icon: React.ReactNode }> = [
  { id: 'notebook', label: '筆記對照', icon: <BookOpenCheck className="h-4 w-4" /> },
  { id: 'zones', label: '掃圖路線', icon: <MapIcon className="h-4 w-4" /> },
  { id: 'radar', label: '限時雷達', icon: <Clock className="h-4 w-4" /> },
  { id: 'fastpath', label: '快速達標推薦', icon: <Sparkles className="h-4 w-4" /> },
  { id: 'fishing', label: '釣魚筆記 (漁師)', icon: <Fish className="h-4 w-4" /> },
];

export default function App() {
  const [progress, setProgress] = useState<UserProgressState>(() => loadProgress());
  const [activeTab, setActiveTab] = useState<ActiveTab>('notebook');
  const [filters, setFilters] = useState<FilterState>({
    search: '',
    job: 'ALL',
    status: 'ALL',
    expansions: [],
    kinds: [],
    achievementOnly: true,
  });

  const [folkloreOpen, setFolkloreOpen] = useState(false);
  const [backupOpen, setBackupOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'info' } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const toastTimerRef = useRef<number | null>(null);
  const firedAlarmKeysRef = useRef<Set<string>>(new Set());
  const tabRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  // Persist to localStorage
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // 1-second Eorzea Time tick
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = useCallback((message: string, kind: 'success' | 'info' = 'success') => {
    setToast({ message, kind });
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2600);
  }, []);

  const itemById = useMemo(() => new Map(dataset.items.map((it) => [it.id, it])), []);
  const checkedSet = useMemo(() => new Set(progress.checkedIds), [progress.checkedIds]);
  const ownedFolkloreSet = useMemo(() => new Set(progress.ownedFolkloreIds), [progress.ownedFolkloreIds]);
  const alarmNodeSet = useMemo(() => new Set(progress.alarmNodeKeys), [progress.alarmNodeKeys]);

  const et = useMemo(() => getEorzeaTime(nowMs), [nowMs]);

  // Fire alarm chimes when alarmed nodes are 60s before spawn or just spawned (deduped per cycle)
  useEffect(() => {
    if (progress.alarmNodeKeys.length === 0) return;

    for (const key of progress.alarmNodeKeys) {
      const [itemIdStr, nodeId] = key.split(':');
      const item = itemById.get(Number(itemIdStr));
      const node = item?.nodes.find((n) => n.nodeId === nodeId);
      if (!item || !node || !node.spawns.length || checkedSet.has(item.id)) continue;

      const win = getNodeWindowState(node.spawns, node.duration, nowMs);
      const dayBucket = Math.floor(nowMs / (175 * 24 * 1000));

      if (!win.isActive && win.secondsUntilNext <= 60 && win.secondsUntilNext > 50) {
        const dedup = `soon:${key}:${win.nextSpawnHour}:${dayBucket}`;
        if (!firedAlarmKeysRef.current.has(dedup)) {
          firedAlarmKeysRef.current.add(dedup);
          if (progress.soundEnabled) playAlarmChime('soon');
          showToast(`提醒：${item.nameTw} 將於 1 分鐘後於 ${node.zoneNameTw} 刷新！`, 'info');
        }
      } else if (win.isActive && win.progressPct < 5) {
        const dedup = `spawn:${key}:${win.activeSpawnHour}:${dayBucket}`;
        if (!firedAlarmKeysRef.current.has(dedup)) {
          firedAlarmKeysRef.current.add(dedup);
          if (progress.soundEnabled) playAlarmChime('spawn');
          showToast(`刷新中：${item.nameTw}（${node.zoneNameTw} ${node.x}, ${node.y}）`, 'info');
        }
      }
    }
  }, [nowMs, progress.alarmNodeKeys, progress.soundEnabled, itemById, checkedSet, showToast]);

  // Achievement counters (official client markable rules)
  const stats = useMemo(() => {
    let minAvailable = 0;
    let btnAvailable = 0;
    let minCount = 0;
    let btnCount = 0;
    for (const it of dataset.items) {
      if (!it.countsForAchievement) continue;
      if (it.jobs.includes('MIN')) {
        minAvailable++;
        if (checkedSet.has(it.id)) minCount++;
      }
      if (it.jobs.includes('BTN')) {
        btnAvailable++;
        if (checkedSet.has(it.id)) btnCount++;
      }
    }
    let fshCount = 0;
    for (const f of fishingDataset.fishes) {
      if (checkedSet.has(f.id)) fshCount++;
    }
    return {
      minAvailable,
      btnAvailable,
      fshAvailable: fishingDataset.fishes.length,
      minCount,
      btnCount,
      fshCount,
    };
  }, [checkedSet]);

  // Global filtered items (used by ZoneSweep & TimedRadar)
  const filteredItems = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return dataset.items.filter((it) => {
      if (filters.achievementOnly && !it.countsForAchievement) return false;
      if (filters.job !== 'ALL' && !it.jobs.includes(filters.job)) return false;
      if (filters.status === 'CHECKED' && !checkedSet.has(it.id)) return false;
      if (filters.status === 'UNCHECKED' && checkedSet.has(it.id)) return false;
      if (filters.expansions.length > 0 && !filters.expansions.includes(it.expansion)) return false;
      if (filters.kinds.length > 0) {
        const matchesKind = filters.kinds.some((k) => {
          if (k === 'NORMAL') return it.tier === 1;
          if (k === 'HIDDEN') return it.isHidden;
          if (k === 'TIMED') return it.isTimed || it.isEphemeral || it.isFolklore;
          if (k === 'FOLKLORE') return it.isFolklore;
          if (k === 'EPHEMERAL') return it.isEphemeral;
          return false;
        });
        if (!matchesKind) return false;
      }
      if (q) {
        const hay = `${it.nameTw} ${it.nameEn} ${it.nameJa} ${it.folkloreBookNameTw ?? ''} ${it.nodes
          .map((n) => `${n.zoneNameTw} ${n.subAreaNameTw ?? ''} ${n.aetheryteTw ?? ''}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [filters, checkedSet]);

  const handleToggleItem = useCallback((id: number) => {
    setProgress((prev) => {
      const set = new Set(prev.checkedIds);
      if (set.has(id)) set.delete(id);
      else set.add(id);
      return { ...prev, checkedIds: [...set], updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleBulkSetItems = useCallback(
    (ids: number[], checked: boolean) => {
      if (ids.length === 0) return;
      setProgress((prev) => {
        const set = new Set(prev.checkedIds);
        for (const id of ids) {
          if (checked) set.add(id);
          else set.delete(id);
        }
        return { ...prev, checkedIds: [...set], updatedAt: new Date().toISOString() };
      });
      showToast(checked ? `已批量標記 ${ids.length} 項為已採集` : `已取消 ${ids.length} 項勾選`);
    },
    [showToast]
  );

  const handleToggleFolkloreBook = useCallback((bookId: number) => {
    setProgress((prev) => {
      const set = new Set(prev.ownedFolkloreIds);
      if (set.has(bookId)) set.delete(bookId);
      else set.add(bookId);
      return { ...prev, ownedFolkloreIds: [...set], updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleSetJobFolkloreBooks = useCallback((job: GatheringJob, owned: boolean) => {
    const jobBookIds = allFolkloreBooks.filter((b) => b.job === job).map((b) => b.id);
    setProgress((prev) => {
      const set = new Set(prev.ownedFolkloreIds);
      for (const id of jobBookIds) {
        if (owned) set.add(id);
        else set.delete(id);
      }
      return { ...prev, ownedFolkloreIds: [...set], updatedAt: new Date().toISOString() };
    });
  }, []);

  const handleToggleAlarm = useCallback(
    (nodeKey: string) => {
      setProgress((prev) => {
        const set = new Set(prev.alarmNodeKeys);
        const adding = !set.has(nodeKey);
        if (adding) set.add(nodeKey);
        else set.delete(nodeKey);
        if (adding && prev.soundEnabled) playAlarmChime('soon');
        return { ...prev, alarmNodeKeys: [...set], updatedAt: new Date().toISOString() };
      });
    },
    []
  );

  const handleCopyText = useCallback(
    async (text: string, label: string) => {
      try {
        await navigator.clipboard.writeText(text);
        showToast(`已複製 ${label}`);
      } catch {
        showToast(`複製失敗，請手動複製`, 'info');
      }
    },
    [showToast]
  );

  const handleSelectJobCard = useCallback((job: GatheringJob) => {
    if (job === 'FSH') {
      setActiveTab('fishing');
      return;
    }
    setActiveTab((prev) => (prev === 'fishing' ? 'notebook' : prev));
    setFilters((prev) => ({
      ...prev,
      job: prev.job === job ? 'ALL' : job,
    }));
  }, []);

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = TABS.length - 1;
    else return;
    e.preventDefault();
    const nextTab = TABS[nextIdx].id;
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const notebookMatchCount = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return dataset.items.filter((it) => {
      if (filters.achievementOnly && !it.countsForAchievement) return false;
      if (filters.expansions.length > 0 && !filters.expansions.includes(it.expansion)) return false;
      if (q) {
        const hay = `${it.nameTw} ${it.nameEn} ${it.nameJa} ${it.folkloreBookNameTw ?? ''} ${it.nodes
          .map((n) => `${n.zoneNameTw} ${n.subAreaNameTw ?? ''} ${n.aetheryteTw ?? ''}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).length;
  }, [filters.achievementOnly, filters.expansions, filters.search]);

  const forcedJob: 'MIN' | 'BTN' | null =
    filters.job === 'MIN' || filters.job === 'BTN' ? filters.job : null;
  const focusedJobForHeader: 'ALL' | GatheringJob = activeTab === 'fishing' ? 'FSH' : filters.job;

  return (
    <div className="min-h-screen pb-14">
      <HeaderDashboard
        et={et}
        minCount={stats.minCount}
        btnCount={stats.btnCount}
        fshCount={stats.fshCount}
        minAvailable={stats.minAvailable}
        btnAvailable={stats.btnAvailable}
        fshAvailable={stats.fshAvailable}
        targets={dataset.meta.targets}
        fshTarget={fishingDataset.meta.targets}
        ownedFolkloreCount={progress.ownedFolkloreIds.length}
        totalFolkloreCount={allFolkloreBooks.length}
        soundEnabled={progress.soundEnabled}
        focusedJob={focusedJobForHeader}
        onToggleSound={() =>
          setProgress((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
        }
        onOpenFolklore={() => setFolkloreOpen(true)}
        onOpenBackup={() => setBackupOpen(true)}
        onSelectJobCard={handleSelectJobCard}
      />

      <main className="mx-auto max-w-7xl px-4 pt-3">
        {/* Accessible Tablist */}
        <div role="tablist" aria-label="檢視模式" className="ff-tablist mb-4">
          {TABS.map((tab, idx) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[tab.id] = el;
                }}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={selected}
                tabIndex={selected ? 0 : -1}
                onClick={() => setActiveTab(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, idx)}
                className="ff-tab"
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* FilterBar (tailored per tab) */}
        {activeTab !== 'fastpath' && activeTab !== 'fishing' && (
          <FilterBar
            filters={filters}
            onChange={(patch) => setFilters((prev) => ({ ...prev, ...patch }))}
            resultCount={activeTab === 'notebook' ? notebookMatchCount : filteredItems.length}
            hideJob={activeTab === 'notebook'}
            hideKind={activeTab === 'notebook' || activeTab === 'radar'}
            hideStatus={activeTab === 'notebook' || activeTab === 'radar'}
          />
        )}

        {/* Active TabPanel */}
        <div role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
          {activeTab === 'notebook' && (
            <NotebookView
              pages={dataset.pages}
              itemById={itemById}
              checkedSet={checkedSet}
              ownedFolkloreIds={ownedFolkloreSet}
              achievementOnly={filters.achievementOnly}
              expansions={filters.expansions}
              search={filters.search}
              forcedJob={forcedJob}
              onSelectJob={(job) => setFilters((prev) => ({ ...prev, job }))}
              onToggleItem={handleToggleItem}
              onBulkSetItems={handleBulkSetItems}
              onCopyText={handleCopyText}
            />
          )}

          {activeTab === 'zones' && (
            <ZoneSweepView
              items={filteredItems}
              nowMs={nowMs}
              checkedSet={checkedSet}
              ownedFolkloreIds={ownedFolkloreSet}
              onToggleItem={handleToggleItem}
              onBulkSetItems={handleBulkSetItems}
              onCopyText={handleCopyText}
            />
          )}

          {activeTab === 'radar' && (
            <TimedRadarView
              items={filteredItems}
              nowMs={nowMs}
              checkedSet={checkedSet}
              ownedFolkloreIds={ownedFolkloreSet}
              alarmNodeKeys={alarmNodeSet}
              jobFilter={filters.job}
              onToggleItem={handleToggleItem}
              onToggleAlarm={handleToggleAlarm}
              onCopyText={handleCopyText}
            />
          )}

          {activeTab === 'fastpath' && (
            <FastPathView
              items={dataset.items}
              folkloreBooks={dataset.folkloreBooks}
              targets={dataset.meta.targets}
              checkedSet={checkedSet}
              ownedFolkloreIds={ownedFolkloreSet}
              forcedJob={forcedJob}
              onSelectJob={(job) => setFilters((prev) => ({ ...prev, job }))}
              onToggleItem={handleToggleItem}
              onToggleFolkloreBook={handleToggleFolkloreBook}
              onCopyText={handleCopyText}
            />
          )}

          {activeTab === 'fishing' && (
            <FishingView
              dataset={fishingDataset}
              nowMs={nowMs}
              checkedSet={checkedSet}
              ownedFolkloreIds={ownedFolkloreSet}
              onToggleItem={handleToggleItem}
              onBulkSetItems={handleBulkSetItems}
              onToggleFolkloreBook={handleToggleFolkloreBook}
              onCopyText={handleCopyText}
            />
          )}
        </div>
      </main>

      <footer className="mx-auto mt-10 max-w-7xl px-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        資料涵蓋版本：{dataset.meta.patchRange}（截斷於 {dataset.meta.maxPatchVersion}）・
        採掘師可計分 {dataset.meta.counts.minExclusive} 種・園藝師可計分 {dataset.meta.counts.btnExclusive} 種・
        漁師可計分 {fishingDataset.meta.counts.total} 種（釣魚 {fishingDataset.meta.counts.rod}／刺魚 {fishingDataset.meta.counts.spear}）・
        進度自動儲存於本機 localStorage
      </footer>

      <FolkloreModal
        open={folkloreOpen}
        books={allFolkloreBooks}
        ownedFolkloreIds={ownedFolkloreSet}
        checkedSet={checkedSet}
        onClose={() => setFolkloreOpen(false)}
        onToggleBook={handleToggleFolkloreBook}
        onSetJobBooks={handleSetJobFolkloreBooks}
      />

      <BackupModal
        open={backupOpen}
        state={progress}
        onClose={() => setBackupOpen(false)}
        onImport={(next) => {
          setProgress(next);
          showToast(`成功匯入 ${next.checkedIds.length} 項進度與 ${next.ownedFolkloreIds.length} 本傳承錄`);
        }}
        onReset={() => {
          setProgress(createEmptyState());
          showToast('已重置全部進度', 'info');
        }}
        onCopyText={handleCopyText}
      />

      <Toast message={toast?.message ?? null} kind={toast?.kind} />
    </div>
  );
}
