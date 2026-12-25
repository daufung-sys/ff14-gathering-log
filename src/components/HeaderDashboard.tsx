import { BookOpen, Clock, Download, Fish, HelpCircle, Leaf, Pickaxe, Users, Volume2, VolumeX, CheckCircle2 } from 'lucide-react';
import type { CopyChannel, GatheringJob, JobTargetMeta } from '../types';
import type { EorzeaTime } from '../utils/eorzeaTime';

interface HeaderDashboardProps {
  et: EorzeaTime;
  minCount: number;
  btnCount: number;
  fshCount: number;
  minAvailable: number;
  btnAvailable: number;
  fshAvailable: number;
  targets: Record<'MIN' | 'BTN', JobTargetMeta>;
  fshTarget: JobTargetMeta;
  ownedFolkloreCount: number;
  totalFolkloreCount: number;
  soundEnabled: boolean;
  copyChannel: CopyChannel;
  friendLoadedName: string | null;
  needsBackupReminder: boolean;
  focusedJob: 'ALL' | GatheringJob;
  onToggleSound: () => void;
  onChangeCopyChannel: (ch: CopyChannel) => void;
  onOpenFolklore: () => void;
  onOpenFriendCompare: () => void;
  onOpenHelp: () => void;
  onOpenBackup: () => void;
  onSelectJobCard: (job: GatheringJob) => void;
}

export function HeaderDashboard({
  et,
  minCount,
  btnCount,
  fshCount,
  minAvailable,
  btnAvailable,
  fshAvailable,
  targets,
  fshTarget,
  ownedFolkloreCount,
  totalFolkloreCount,
  soundEnabled,
  copyChannel,
  friendLoadedName,
  needsBackupReminder,
  focusedJob,
  onToggleSound,
  onChangeCopyChannel,
  onOpenFolklore,
  onOpenFriendCompare,
  onOpenHelp,
  onOpenBackup,
  onSelectJobCard,
}: HeaderDashboardProps) {
  const minuteProgressPct = ((et.minute + et.second / 60) / 60) * 100;

  return (
    <header
      className="border-b"
      style={{
        background: 'linear-gradient(180deg, #101725 0%, #0b0f17 100%)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 py-4">
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-bold tracking-tight sm:text-xl" style={{ color: 'var(--text-primary)' }}>
              <span
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border text-sm font-black"
                style={{
                  borderColor: 'rgba(229, 184, 75, 0.4)',
                  backgroundColor: 'var(--accent-gold-dim)',
                  color: 'var(--accent-gold)',
                }}
              >
                採
              </span>
              FF14 採集筆記追蹤器
              <span className="ff-badge" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)', border: '1px solid var(--border-subtle)' }}>
                繁中服 2.0–7.3
              </span>
            </h1>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              大地使者三職成就追蹤：專研採掘筆記7・專研採伐筆記7・專研釣魚筆記7（依官方客戶端標記規則計分）
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Live Eorzea Clock */}
            <div
              className="flex items-center gap-2.5 rounded-lg border px-3 py-1.5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
              }}
              title="艾奧傑亞時間 (現實 175 秒 = ET 1 小時)"
            >
              <Clock className="h-4 w-4" style={{ color: 'var(--accent-blue)' }} />
              <div className="leading-tight">
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>ET</span>
                  <span className="tabular-nums text-base font-bold" style={{ color: 'var(--text-primary)' }}>{et.formatted}</span>
                </div>
                <div className="mt-0.5 h-1 w-20 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-elevated)' }}>
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${minuteProgressPct}%`,
                      backgroundColor: 'var(--accent-blue)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Copy Macro Channel Switcher */}
            <div
              className="inline-flex overflow-hidden rounded-lg border text-xs"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              title="切換複製座標時的遊戲頻道巨集"
            >
              {(['/e', '/p', '/fc'] as const).map((ch) => {
                const active = copyChannel === ch;
                return (
                  <button
                    key={ch}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onChangeCopyChannel(ch)}
                    className="cursor-pointer px-2.5 py-2 font-mono font-semibold transition-colors"
                    style={{
                      backgroundColor: active ? 'var(--accent-gold-dim)' : 'transparent',
                      color: active ? 'var(--accent-gold)' : 'var(--text-muted)',
                    }}
                    title={ch === '/e' ? '默認頻道 (/e 僅自己見)' : ch === '/p' ? '小隊頻道 (/p)' : '部隊頻道 (/fc)'}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              className="btn-surface"
              onClick={onToggleSound}
              title={soundEnabled ? '提示音已開啟' : '提示音已靜音'}
              aria-pressed={soundEnabled}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4" style={{ color: 'var(--accent-emerald)' }} />
              ) : (
                <VolumeX className="h-4 w-4" style={{ color: 'var(--text-muted)' }} />
              )}
              <span className="hidden sm:inline">{soundEnabled ? '音效開' : '靜音'}</span>
            </button>

            <button
              type="button"
              className="btn-surface"
              onClick={onOpenFriendCompare}
              style={
                friendLoadedName
                  ? {
                      borderColor: 'rgba(56, 189, 248, 0.5)',
                      backgroundColor: 'var(--accent-sky-dim)',
                      color: 'var(--accent-sky)',
                    }
                  : undefined
              }
              title="分享進度連結或對比好友進度"
            >
              <Users className="h-4 w-4" />
              <span className="hidden sm:inline">{friendLoadedName ? `對比中` : '好友對比'}</span>
            </button>

            <button type="button" className="btn-surface btn-gold" onClick={onOpenFolklore}>
              <BookOpen className="h-4 w-4" />
              <span>傳承錄</span>
              <span className="tabular-nums text-xs opacity-90">
                {ownedFolkloreCount}/{totalFolkloreCount}
              </span>
            </button>

            <button
              type="button"
              className="btn-surface relative"
              onClick={onOpenBackup}
              title={needsBackupReminder ? '超過 7 天未備份，建議下載 .json 備份檔' : '進度備份 / 匯入 / 重置'}
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">備份 / 匯入</span>
              {needsBackupReminder && (
                <span
                  className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full ring-2 ring-[#0b0f17]"
                  style={{ backgroundColor: 'var(--accent-amber)' }}
                  aria-label="建議備份提醒"
                />
              )}
            </button>

            <button
              type="button"
              className="btn-surface px-2.5"
              onClick={onOpenHelp}
              title="使用說明與組隊小技巧"
              aria-label="使用說明"
            >
              <HelpCircle className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Achievement Progress Cards */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <AchievementCard
            job="MIN"
            label="採掘師"
            meta={targets.MIN}
            count={minCount}
            available={minAvailable}
            accent="var(--accent-gold)"
            accentDim="var(--accent-gold-dim)"
            active={focusedJob === 'MIN'}
            icon={<Pickaxe className="h-5 w-5" />}
            onClick={() => onSelectJobCard('MIN')}
          />
          <AchievementCard
            job="BTN"
            label="園藝師"
            meta={targets.BTN}
            count={btnCount}
            available={btnAvailable}
            accent="var(--accent-emerald)"
            accentDim="var(--accent-emerald-dim)"
            active={focusedJob === 'BTN'}
            icon={<Leaf className="h-5 w-5" />}
            onClick={() => onSelectJobCard('BTN')}
          />
          <AchievementCard
            job="FSH"
            label="漁師"
            meta={fshTarget}
            count={fshCount}
            available={fshAvailable}
            accent="var(--accent-sky)"
            accentDim="var(--accent-sky-dim)"
            active={focusedJob === 'FSH'}
            icon={<Fish className="h-5 w-5" />}
            onClick={() => onSelectJobCard('FSH')}
          />
        </div>
      </div>
    </header>
  );
}

interface AchievementCardProps {
  job: GatheringJob;
  label: string;
  meta: JobTargetMeta;
  count: number;
  available: number;
  accent: string;
  accentDim: string;
  active: boolean;
  icon: React.ReactNode;
  onClick: () => void;
}

function AchievementCard({
  label,
  meta,
  count,
  available,
  accent,
  accentDim,
  active,
  icon,
  onClick,
}: AchievementCardProps) {
  const doneVII = count >= meta.vii;
  const doneVIII = count >= meta.viii;
  const remainingVII = Math.max(0, meta.vii - count);
  const pctVII = Math.min(100, (count / meta.vii) * 100);
  const pctVIII = Math.min(100, (count / meta.viii) * 100);

  return (
    <button
      type="button"
      onClick={onClick}
      className="group ff-card w-full cursor-pointer p-3.5 text-left transition-colors"
      style={{
        borderColor: active ? accent : doneVII ? 'rgba(52, 211, 153, 0.5)' : 'var(--border-subtle)',
        backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-surface)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
            style={{ backgroundColor: accentDim, color: accent }}
          >
            {icon}
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {meta.labelVII}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                （{label}・獎勵：{meta.rewardVII}）
              </span>
            </div>
            <div className="tabular-nums mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              2.0–7.3 可計分素材共 <strong style={{ color: 'var(--text-primary)' }}>{available}</strong> 種
              {active && <span className="ml-2 font-medium" style={{ color: accent }}>● 篩選中</span>}
            </div>
          </div>
        </div>

        <div className="text-right">
          <div className="tabular-nums text-lg font-extrabold leading-none" style={{ color: doneVII ? 'var(--accent-emerald)' : accent }}>
            {count}
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              {' '}
              / {meta.vii}
            </span>
          </div>
          <div className="mt-1">
            {doneVII ? (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-emerald-dim)', color: 'var(--accent-emerald)' }}>
                <CheckCircle2 className="h-3 w-3" /> 已達成筆記7
              </span>
            ) : (
              <span className="ff-badge tabular-nums" style={{ backgroundColor: accentDim, color: accent }}>
                還差 {remainingVII} 種
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Primary Progress Bar: VII */}
      <div className="mt-3">
        <div className="h-2.5 w-full overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-canvas)' }}>
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${pctVII}%`,
              backgroundColor: doneVII ? 'var(--accent-emerald)' : accent,
            }}
          />
        </div>
        <div className="tabular-nums mt-1.5 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>筆記7 進度：{pctVII.toFixed(1)}%</span>
          <span>
            {doneVIII ? `✓ 已達成${meta.labelVIII}` : `${meta.labelVIII}：${count} / ${meta.viii} (${pctVIII.toFixed(0)}%)`}
          </span>
        </div>
      </div>
    </button>
  );
}
