import { useState } from 'react';
import {
  Anchor,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Cloud,
  Copy,
  Fish,
  Map as MapIcon,
  MapPin,
  Sparkles,
  Target,
  Waves,
} from 'lucide-react';
import type { CopyChannel, FishingDataset, FishingSpotRecord, FishRecord, FishSourceInfo, MapModalRequest } from '../types';
import { formatDuration, formatEtWindows, getNodeWindowState } from '../utils/eorzeaTime';
import { buildFishMapRequest } from '../utils/mapRequests';

interface FishRowProps {
  fish: FishRecord;
  dataset: FishingDataset;
  spotById: Map<number, FishingSpotRecord>;
  nowMs: number;
  checked: boolean;
  ownedFolkloreIds: Set<number>;
  onToggle: (id: number) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
  copyChannel?: CopyChannel;
  preferredSpotId?: number;
  deferred?: boolean;
}

const TUG_LABELS: Record<number, { text: string; color: string; bg: string }> = {
  2: { text: '! 輕竿', color: 'var(--accent-emerald)', bg: 'var(--accent-emerald-dim)' },
  0: { text: '!! 中竿', color: 'var(--accent-amber)', bg: 'var(--accent-amber-dim)' },
  1: { text: '!!! 魚王竿', color: 'var(--accent-rose)', bg: 'var(--accent-rose-dim)' },
};

const HOOKSET_LABELS: Record<number, string> = {
  1: '強力提鉤',
  2: '精準提鉤',
};

const SHADOW_LABELS: Record<number, string> = {
  0: '小魚影',
  1: '中魚影',
  2: '大魚影',
};

const SPEED_LABELS: Record<number, string> = {
  0: '極慢',
  1: '慢',
  2: '普通',
  3: '快',
  4: '很快',
  5: '極快',
};

export function formatSpotDisplay(spot?: FishingSpotRecord): string {
  if (!spot) return '';
  if (!spot.nameTw || spot.nameTw === spot.zoneNameTw) return spot.zoneNameTw;
  return `${spot.zoneNameTw}・${spot.nameTw}`;
}

export function FishIcon({ src, alt, isSpear }: { src: string; alt: string; isSpear: boolean }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
        style={{
          backgroundColor: 'var(--accent-sky-dim)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--accent-sky)',
        }}
      >
        {isSpear ? <Target className="h-5 w-5" /> : <Fish className="h-5 w-5" />}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      width={40}
      height={40}
      loading="lazy"
      decoding="async"
      onError={() => setFailed(true)}
      className="h-10 w-10 shrink-0 rounded-lg border object-cover"
      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
    />
  );
}

function buildFishCoordText(
  fish: FishRecord,
  spot: FishingSpotRecord,
  src: FishSourceInfo | undefined,
  dataset: FishingDataset,
  channel: CopyChannel = '/e'
): string {
  const spotLabel = formatSpotDisplay(spot);
  const tp = spot.aetheryteTw ? ` 傳送:${spot.aetheryteTw}` : '';
  const bait = src?.baitId ? ` 魚餌:${dataset.baits[src.baitId]?.nameTw ?? ''}` : '';
  const win = src?.spawn !== undefined && src?.durationHours ? ` ${formatEtWindows([src.spawn], src.durationHours * 60)}` : '';
  return `${channel} ${fish.nameTw} ${spotLabel} (${spot.x}, ${spot.y})${tp}${bait}${win}`;
}

export function FishRow({
  fish,
  dataset,
  spotById,
  nowMs,
  checked,
  ownedFolkloreIds,
  onToggle,
  onCopyText,
  onOpenMap,
  copyChannel = '/e',
  preferredSpotId,
  deferred = true,
}: FishRowProps) {
  const [expanded, setExpanded] = useState(false);

  const orderedSources = preferredSpotId
    ? [...fish.sources].sort((a, b) => (a.spotId === preferredSpotId ? -1 : b.spotId === preferredSpotId ? 1 : 0))
    : fish.sources;

  const primarySrc = orderedSources[0];
  const primarySpot = primarySrc ? spotById.get(primarySrc.spotId) : spotById.get(fish.spotIds[0]);
  const extraSources = orderedSources.slice(1);
  const hasBook = fish.folkloreBookId !== null && ownedFolkloreIds.has(fish.folkloreBookId);

  const windowState =
    primarySrc?.spawn !== undefined && primarySrc?.durationHours
      ? getNodeWindowState([primarySrc.spawn], primarySrc.durationHours * 60, nowMs)
      : null;

  const tugMeta = primarySrc?.tug !== undefined ? TUG_LABELS[primarySrc.tug] : undefined;
  const baitMeta = primarySrc?.baitId ? dataset.baits[primarySrc.baitId] : undefined;

  return (
    <div
      className={`rounded-lg border px-2 py-2 transition-colors ${deferred ? 'deferred-row' : ''}`}
      style={{
        backgroundColor: checked ? 'rgba(56, 189, 248, 0.06)' : 'var(--bg-surface)',
        borderColor: checked ? 'rgba(56, 189, 248, 0.32)' : 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:flex-nowrap">
        <label className="ff-check-label shrink-0" title={checked ? '標記為未釣獲' : '標記為已釣獲'}>
          <input
            type="checkbox"
            className="ff-checkbox ff-checkbox--sky"
            checked={checked}
            onChange={() => onToggle(fish.id)}
            aria-label={`${fish.nameTw} ${checked ? '已釣獲' : '未釣獲'}`}
          />
        </label>

        <FishIcon src={fish.icon} alt={fish.nameTw} isSpear={fish.kind === 'spear'} />

        <div className="min-w-[200px] flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span
              className={`font-semibold ${checked ? 'line-through opacity-65' : ''}`}
              style={{ color: 'var(--text-primary)' }}
            >
              {fish.nameTw}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onCopyText(fish.nameTw, `名稱「${fish.nameTw}」`);
              }}
              title="複製資源名稱"
              aria-label={`複製 ${fish.nameTw}`}
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors hover:border-[var(--accent-sky)] hover:text-[var(--accent-sky)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <Copy className="h-3 w-3" />
            </button>
            <span className="tabular-nums text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Lv.{fish.level}
            </span>
            <span
              className="ff-badge tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {fish.patch}
            </span>
            {windowState?.isActive && (
              <span className="ff-badge tabular-nums" style={{ backgroundColor: 'var(--accent-rose-dim)', color: 'var(--accent-rose)' }}>
                可釣中 剩 {formatDuration(windowState.remainingRealSeconds ?? 0)}
              </span>
            )}
          </div>

          {fish.nameEn && (
            <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
              {fish.nameEn}
            </div>
          )}

          {/* Badges */}
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {fish.kind === 'spear' ? (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-sky-dim)', color: 'var(--accent-sky)' }}>
                <Target className="h-3 w-3" /> 刺魚
              </span>
            ) : fish.isOcean ? (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                <Anchor className="h-3 w-3" /> 出海垂釣 {fish.oceanStars > 0 ? '★'.repeat(fish.oceanStars) : ''}
              </span>
            ) : (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-sky-dim)', color: 'var(--accent-sky)' }}>
                <Waves className="h-3 w-3" /> 釣魚
              </span>
            )}
            {fish.tier === 1 && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-emerald-dim)', color: 'var(--accent-emerald)' }}>
                常駐
              </span>
            )}
            {fish.isTimed && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                <Clock className="h-3 w-3" /> 限時
              </span>
            )}
            {fish.hasWeather && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
                <Cloud className="h-3 w-3" /> 天氣
              </span>
            )}
            {fish.hasPredator && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-rose-dim)', color: 'var(--accent-rose)' }}>
                <Sparkles className="h-3 w-3" /> 魚識
              </span>
            )}
            {primarySrc?.snagging && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
                釣組
              </span>
            )}
            {tugMeta && (
              <span className="ff-badge" style={{ backgroundColor: tugMeta.bg, color: tugMeta.color }}>
                {tugMeta.text}
              </span>
            )}
            {fish.isFolklore && (
              <span
                className="ff-badge"
                style={{
                  backgroundColor: hasBook ? 'var(--accent-emerald-dim)' : 'var(--accent-purple-dim)',
                  color: hasBook ? 'var(--accent-emerald)' : 'var(--accent-purple)',
                }}
              >
                <BookOpen className="h-3 w-3" />
                {fish.folkloreBookNameTw || '魚類傳承錄'}
                {hasBook ? ' (已擁有)' : ' (未購)'}
              </span>
            )}
          </div>

          {/* Actionable Fishing Conditions */}
          {primarySrc && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {fish.kind === 'rod' && baitMeta && (
                <span>
                  {baitMeta.isFish ? (
                    <>以小釣大：<strong style={{ color: 'var(--accent-amber)' }}>{baitMeta.nameTw}</strong></>
                  ) : (
                    <>魚餌：<strong style={{ color: 'var(--text-primary)' }}>{baitMeta.nameTw}</strong></>
                  )}
                </span>
              )}
              {fish.kind === 'rod' && primarySrc.hookset && HOOKSET_LABELS[primarySrc.hookset] && (
                <span>{HOOKSET_LABELS[primarySrc.hookset]}</span>
              )}
              {fish.kind === 'spear' && primarySrc.shadowSize !== undefined && (
                <span>魚影：<strong style={{ color: 'var(--text-primary)' }}>{SHADOW_LABELS[primarySrc.shadowSize] ?? '?'}</strong></span>
              )}
              {fish.kind === 'spear' && primarySrc.speed !== undefined && (
                <span>速度：<strong style={{ color: 'var(--text-primary)' }}>{SPEED_LABELS[primarySrc.speed] ?? '?'}</strong></span>
              )}
              {primarySrc.weathers && primarySrc.weathers.length > 0 && (
                <span style={{ color: 'var(--accent-amber)' }}>
                  天氣：
                  {primarySrc.weathersFrom && primarySrc.weathersFrom.length > 0
                    ? `${primarySrc.weathersFrom.map((w) => dataset.weathers[w] ?? `#${w}`).join('/')} → `
                    : ''}
                  {primarySrc.weathers.map((w) => dataset.weathers[w] ?? `#${w}`).join('/')}
                </span>
              )}
              {primarySrc.predators && primarySrc.predators.length > 0 && (
                <span style={{ color: 'var(--accent-rose)' }}>
                  魚識：
                  {primarySrc.predators
                    .map((p) => `${dataset.baits[p.id]?.nameTw ?? `#${p.id}`}×${p.amount}`)
                    .join('、')}
                </span>
              )}
              {primarySrc.minGathering && primarySrc.minGathering > 0 && (
                <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  獲得力≥{primarySrc.minGathering}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Spot Location */}
        {primarySpot && (
          <div
            className="flex w-full items-center justify-between gap-2 border-t pt-2 sm:w-auto sm:min-w-[235px] sm:justify-end sm:border-t-0 sm:pt-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-left sm:text-right">
              <div className="flex flex-wrap items-center gap-1 text-xs font-medium sm:justify-end" style={{ color: 'var(--text-primary)' }}>
                <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-sky)' }} />
                <span>{formatSpotDisplay(primarySpot)}</span>
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  ({primarySpot.x}, {primarySpot.y})
                </span>
              </div>
              {primarySpot.aetheryteTw && (
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  傳送：{primarySpot.aetheryteTw}
                </div>
              )}
              {primarySrc?.spawn !== undefined && primarySrc.durationHours && (
                <div className="tabular-nums mt-0.5 text-[11px] font-medium" style={{ color: 'var(--accent-blue)' }}>
                  {formatEtWindows([primarySrc.spawn], primarySrc.durationHours * 60)}
                  {windowState && !windowState.isActive && ` ・ 下次 ${formatDuration(windowState.secondsUntilNext)}`}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {onOpenMap && primarySpot.mapId > 0 && (
                <button
                  type="button"
                  className="btn-surface px-2"
                  onClick={() => onOpenMap(buildFishMapRequest(fish, primarySpot, dataset, spotById, copyChannel))}
                  title="在遊戲地圖上查看釣場座標"
                  aria-label={`在地圖查看 ${fish.nameTw}`}
                >
                  <MapIcon className="h-3.5 w-3.5" style={{ color: 'var(--accent-sky)' }} />
                </button>
              )}
              <button
                type="button"
                className="btn-surface px-2"
                onClick={() => onCopyText(buildFishCoordText(fish, primarySpot, primarySrc, dataset, copyChannel), `${fish.nameTw} 座標 (${copyChannel})`)}
                title="複製釣點與魚餌資訊"
                aria-label={`複製 ${fish.nameTw} 座標`}
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              {extraSources.length > 0 && (
                <button
                  type="button"
                  className="btn-surface px-2 text-xs"
                  onClick={() => setExpanded((v) => !v)}
                  aria-expanded={expanded}
                >
                  +{extraSources.length}
                  {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Extra spots */}
      {expanded && extraSources.length > 0 && (
        <div
          className="mt-2 space-y-1.5 border-t pt-2 pl-2 sm:pl-12"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {extraSources.map((src, idx) => {
            const sp = spotById.get(src.spotId);
            if (!sp) return null;
            const bm = src.baitId ? dataset.baits[src.baitId] : undefined;
            return (
              <div key={`${src.spotId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex flex-wrap items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                  <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                    {formatSpotDisplay(sp)}
                  </span>
                  <span className="tabular-nums">({sp.x}, {sp.y})</span>
                  {sp.aetheryteTw && <span style={{ color: 'var(--text-muted)' }}>傳送：{sp.aetheryteTw}</span>}
                  {bm && <span style={{ color: 'var(--accent-sky)' }}>{bm.isFish ? `以小釣大:${bm.nameTw}` : `餌:${bm.nameTw}`}</span>}
                  {src.spawn !== undefined && src.durationHours && (
                    <span className="tabular-nums" style={{ color: 'var(--accent-blue)' }}>
                      {formatEtWindows([src.spawn], src.durationHours * 60)}
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {onOpenMap && sp.mapId > 0 && (
                    <button
                      type="button"
                      className="btn-surface px-2 py-1 text-[11px]"
                      onClick={() => onOpenMap(buildFishMapRequest(fish, sp, dataset, spotById, copyChannel))}
                      title="在遊戲地圖上查看釣場座標"
                    >
                      <MapIcon className="h-3 w-3" style={{ color: 'var(--accent-sky)' }} /> 地圖
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn-surface px-2 py-1 text-[11px]"
                    onClick={() => onCopyText(buildFishCoordText(fish, sp, src, dataset, copyChannel), `${fish.nameTw} 座標 (${copyChannel})`)}
                  >
                    <Copy className="h-3 w-3" /> 複製
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
