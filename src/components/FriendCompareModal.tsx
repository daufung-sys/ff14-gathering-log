import { useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Fish, Leaf, Link2, MapPin, Pickaxe, Trash2, Users, X } from 'lucide-react';
import type { FishingDataset, FriendProgress, GatheringDataset } from '../types';
import { buildShareUrl, decodeShareCode, encodeShareCode } from '../utils/shareCodec';

interface FriendCompareModalProps {
  open: boolean;
  initialTab?: 'share' | 'compare';
  profileName: string;
  checkedIds: number[];
  checkedSet: Set<number>;
  sharedItemCredit?: Record<string, 'MIN' | 'BTN'>;
  allTrackableIds: number[];
  gatheringDataset: GatheringDataset;
  fishingDataset: FishingDataset;
  friend: FriendProgress | null;
  coopBothUncheckedOnly: boolean;
  onClose: () => void;
  onChangeProfileName: (name: string) => void;
  onLoadFriend: (friend: FriendProgress) => void;
  onClearFriend: () => void;
  onToggleCoopOnly: (next: boolean) => void;
  onCopyText: (text: string, label: string) => void;
}

export function FriendCompareModal({
  open,
  initialTab = 'share',
  profileName,
  checkedIds,
  checkedSet,
  sharedItemCredit,
  allTrackableIds,
  gatheringDataset,
  fishingDataset,
  friend,
  coopBothUncheckedOnly,
  onClose,
  onChangeProfileName,
  onLoadFriend,
  onClearFriend,
  onToggleCoopOnly,
  onCopyText,
}: FriendCompareModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [tab, setTab] = useState<'share' | 'compare'>(initialTab);
  const [pasteInput, setPasteInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      setTab(friend ? 'compare' : initialTab);
      setError(null);
      el.showModal();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open, initialTab, friend]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el || 'closedBy' in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) el.close();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointerup', onUp);
    };
  }, []);

  const myShareCode = useMemo(
    () => (open ? encodeShareCode(profileName, checkedIds, allTrackableIds) : ''),
    [open, profileName, checkedIds, allTrackableIds]
  );

  const compareStats = useMemo(() => {
    const countFor = (set: Set<number>, creditMap?: Record<string, 'MIN' | 'BTN'>) => {
      let min = 0;
      let btn = 0;
      for (const it of gatheringDataset.items) {
        if (!it.countsForAchievement || !set.has(it.id)) continue;
        if (it.isShared && creditMap) {
          const credit = creditMap[String(it.id)];
          if (credit === 'MIN' && it.jobs.includes('MIN')) min++;
          else if (credit === 'BTN' && it.jobs.includes('BTN')) btn++;
          continue;
        }
        if (it.jobs.includes('MIN')) min++;
        if (it.jobs.includes('BTN')) btn++;
      }
      let fsh = 0;
      for (const f of fishingDataset.fishes) {
        if (set.has(f.id)) fsh++;
      }
      return { min, btn, fsh };
    };

    const mine = countFor(checkedSet, sharedItemCredit);
    if (!friend) return { mine, theirs: null, mutualGatherCount: 0, mutualFishCount: 0, topMaps: [], topSpots: [] };

    const theirs = countFor(friend.checkedSet);

    let mutualGatherCount = 0;
    const gatherByMap = new Map<string, number>();
    for (const it of gatheringDataset.items) {
      if (!it.countsForAchievement) continue;
      if (checkedSet.has(it.id) || friend.checkedSet.has(it.id)) continue;
      mutualGatherCount++;
      const seen = new Set<string>();
      for (const n of it.nodes) {
        if (seen.has(n.zoneNameTw)) continue;
        seen.add(n.zoneNameTw);
        gatherByMap.set(n.zoneNameTw, (gatherByMap.get(n.zoneNameTw) ?? 0) + 1);
      }
    }
    const topMaps = [...gatherByMap.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5);

    let mutualFishCount = 0;
    for (const f of fishingDataset.fishes) {
      if (!checkedSet.has(f.id) && !friend.checkedSet.has(f.id)) mutualFishCount++;
    }
    const topSpots = fishingDataset.spots
      .map((sp) => {
        const count = sp.fishIds.filter((id) => !checkedSet.has(id) && !friend.checkedSet.has(id)).length;
        const label = sp.nameTw === sp.zoneNameTw ? sp.zoneNameTw : `${sp.zoneNameTw}・${sp.nameTw}`;
        return { label, count };
      })
      .filter((x) => x.count > 0)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return { mine, theirs, mutualGatherCount, mutualFishCount, topMaps, topSpots };
  }, [gatheringDataset, fishingDataset, checkedSet, sharedItemCredit, friend]);

  const handleLoad = () => {
    const decoded = decodeShareCode(pasteInput, allTrackableIds);
    if (!decoded) {
      setError('無效的分享連結或分享碼，請確認貼上的內容以 #share=v1. 或 v1. 開頭。');
      return;
    }
    setError(null);
    setPasteInput('');
    onLoadFriend({
      name: decoded.name,
      checkedSet: new Set(decoded.checkedIds),
      rawCode: decoded.rawCode,
    });
  };

  const handleClose = () => {
    const el = dialogRef.current;
    if (el) el.returnValue = '';
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="friend-modal-title"
      className="ff-dialog"
      onClose={handleClose}
    >
      <div className="flex max-h-[85vh] flex-col">
        <div
          className="flex items-center justify-between gap-2 border-b px-5 py-3.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h1 id="friend-modal-title" className="flex items-center gap-2 text-base font-bold">
            <Users className="h-5 w-5" style={{ color: 'var(--accent-sky)' }} />
            好友進度分享與對比
          </h1>
          <button type="button" className="btn-surface px-2" onClick={() => dialogRef.current?.close()} aria-label="關閉">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Sub-tabs */}
        <div className="flex border-b px-5" style={{ borderColor: 'var(--border-subtle)' }}>
          {(
            [
              { id: 'share', label: '分享我的進度' },
              { id: 'compare', label: friend ? `對比好友（${friend.name}）` : '對比好友進度' },
            ] as const
          ).map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className="relative cursor-pointer px-4 py-2.5 text-sm font-semibold"
                style={{ color: active ? 'var(--accent-sky)' : 'var(--text-secondary)' }}
              >
                {t.label}
                {active && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[3px]"
                    style={{ backgroundColor: 'var(--accent-sky)' }}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm">
          {tab === 'share' && (
            <>
              <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  你的角色名稱／暱稱（顯示在朋友的對比畫面上）
                </label>
                <input
                  type="text"
                  maxLength={24}
                  value={profileName}
                  onChange={(e) => onChangeProfileName(e.target.value)}
                  placeholder="例如：小光戰"
                  className="mt-1.5 w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-[var(--accent-sky)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                <div className="tabular-nums mt-3 flex flex-wrap gap-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  <span style={{ color: 'var(--accent-gold)' }}>採掘 {compareStats.mine.min}/220</span>
                  <span style={{ color: 'var(--accent-emerald)' }}>園藝 {compareStats.mine.btn}/340</span>
                  <span style={{ color: 'var(--accent-sky)' }}>釣魚 {compareStats.mine.fsh}/1140</span>
                </div>
              </div>

              <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  免伺服器壓縮分享（{myShareCode.length} 字元）
                </div>
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  直接貼上連結到 Discord，朋友打開就會自動載入你的進度做對比（不會覆蓋朋友自己的存檔）。
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-surface font-semibold"
                    style={{
                      borderColor: 'rgba(56, 189, 248, 0.5)',
                      backgroundColor: 'var(--accent-sky-dim)',
                      color: 'var(--accent-sky)',
                    }}
                    onClick={() => onCopyText(buildShareUrl(myShareCode), '好友進度分享連結')}
                  >
                    <Link2 className="h-4 w-4" /> 複製分享連結
                  </button>
                  <button
                    type="button"
                    className="btn-surface"
                    onClick={() => onCopyText(myShareCode, '精簡分享碼')}
                  >
                    <Copy className="h-4 w-4" /> 複製分享碼
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'compare' && (
            <>
              <div className="rounded-lg border p-3.5" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                <label className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  貼上朋友的分享連結或分享碼
                </label>
                <textarea
                  rows={2}
                  value={pasteInput}
                  onChange={(e) => setPasteInput(e.target.value)}
                  placeholder="https://...#share=v1.xxx.yyy 或 v1.xxx.yyy"
                  className="mt-2 w-full rounded-lg border p-2 font-mono text-xs outline-none focus:border-[var(--accent-sky)]"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
                {error && (
                  <p className="mt-1.5 text-xs font-medium" style={{ color: 'var(--accent-rose)' }}>
                    {error}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap justify-end gap-2">
                  {friend && (
                    <button
                      type="button"
                      className="btn-surface"
                      style={{ color: 'var(--accent-rose)', borderColor: 'rgba(251, 113, 133, 0.4)' }}
                      onClick={onClearFriend}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> 清除好友對比
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={!pasteInput.trim()}
                    className="btn-surface font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                    style={{
                      borderColor: 'rgba(56, 189, 248, 0.5)',
                      backgroundColor: 'var(--accent-sky-dim)',
                      color: 'var(--accent-sky)',
                    }}
                    onClick={handleLoad}
                  >
                    載入對比
                  </button>
                </div>
              </div>

              {friend && compareStats.theirs && (
                <>
                  {/* Side-by-side comparison */}
                  <div className="grid gap-2.5 sm:grid-cols-3">
                    <CompareJobCard
                      label="採掘師"
                      icon={<Pickaxe className="h-4 w-4" />}
                      accent="var(--accent-gold)"
                      mine={compareStats.mine.min}
                      theirs={compareStats.theirs.min}
                      friendName={friend.name}
                      target={220}
                    />
                    <CompareJobCard
                      label="園藝師"
                      icon={<Leaf className="h-4 w-4" />}
                      accent="var(--accent-emerald)"
                      mine={compareStats.mine.btn}
                      theirs={compareStats.theirs.btn}
                      friendName={friend.name}
                      target={340}
                    />
                    <CompareJobCard
                      label="漁師"
                      icon={<Fish className="h-4 w-4" />}
                      accent="var(--accent-sky)"
                      mine={compareStats.mine.fsh}
                      theirs={compareStats.theirs.fsh}
                      friendName={friend.name}
                      target={1140}
                    />
                  </div>

                  {/* Co-op mutual missing switch */}
                  <div
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3.5"
                    style={{
                      borderColor: coopBothUncheckedOnly ? 'var(--accent-emerald)' : 'var(--border-strong)',
                      backgroundColor: coopBothUncheckedOnly ? 'var(--accent-emerald-dim)' : 'var(--bg-elevated)',
                    }}
                  >
                    <div>
                      <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        共同缺漏篩選（組隊掃圖模式）
                      </div>
                      <div className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        兩人共同未採 <strong>{compareStats.mutualGatherCount}</strong> 項・共同未釣 <strong>{compareStats.mutualFishCount}</strong> 種
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-surface font-semibold"
                      style={{
                        borderColor: coopBothUncheckedOnly ? 'var(--accent-emerald)' : 'var(--border-strong)',
                        backgroundColor: coopBothUncheckedOnly ? 'var(--bg-canvas)' : 'var(--accent-emerald-dim)',
                        color: 'var(--accent-emerald)',
                      }}
                      onClick={() => {
                        onToggleCoopOnly(!coopBothUncheckedOnly);
                        if (!coopBothUncheckedOnly) dialogRef.current?.close();
                      }}
                    >
                      {coopBothUncheckedOnly ? '關閉共同篩選' : '只看兩人共同未採／未釣'}
                    </button>
                  </div>

                  {/* Top mutual maps & fishing spots */}
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent-gold)' }}>
                        <MapPin className="h-3.5 w-3.5" /> TOP 5 共同未採地圖
                      </div>
                      {compareStats.topMaps.length === 0 ? (
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>沒有共同未採項目！</div>
                      ) : (
                        <ul className="space-y-1 text-xs">
                          {compareStats.topMaps.map(([name, cnt]) => (
                            <li key={name} className="flex justify-between">
                              <span style={{ color: 'var(--text-primary)' }}>{name}</span>
                              <span className="tabular-nums font-semibold" style={{ color: 'var(--accent-gold)' }}>{cnt} 項</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--accent-sky)' }}>
                        <Fish className="h-3.5 w-3.5" /> TOP 5 共同未釣釣場
                      </div>
                      {compareStats.topSpots.length === 0 ? (
                        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>沒有共同未釣魚類！</div>
                      ) : (
                        <ul className="space-y-1 text-xs">
                          {compareStats.topSpots.map((s) => (
                            <li key={s.label} className="flex justify-between gap-2">
                              <span className="truncate" style={{ color: 'var(--text-primary)' }}>{s.label}</span>
                              <span className="tabular-nums shrink-0 font-semibold" style={{ color: 'var(--accent-sky)' }}>{s.count} 種</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                </>
              )}
            </>
          )}
        </div>
      </div>
    </dialog>
  );
}

function CompareJobCard({
  label,
  icon,
  accent,
  mine,
  theirs,
  friendName,
  target,
}: {
  label: string;
  icon: React.ReactNode;
  accent: string;
  mine: number;
  theirs: number;
  friendName: string;
  target: number;
}) {
  return (
    <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-canvas)', borderColor: 'var(--border-subtle)' }}>
      <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: accent }}>
        {icon}
        <span>{label}（目標 {target}）</span>
      </div>
      <div className="tabular-nums mt-2 space-y-1 text-xs">
        <div className="flex justify-between">
          <span style={{ color: 'var(--text-secondary)' }}>你</span>
          <strong style={{ color: 'var(--text-primary)' }}>{mine} / {target}</strong>
        </div>
        <div className="flex justify-between">
          <span className="truncate pr-1" style={{ color: 'var(--text-secondary)' }}>{friendName}</span>
          <strong style={{ color: accent }}>{theirs} / {target}</strong>
        </div>
      </div>
    </div>
  );
}
