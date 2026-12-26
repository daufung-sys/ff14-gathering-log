import { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  EyeOff,
  Leaf,
  Map as MapIcon,
  MapPin,
  Pickaxe,
  Sparkles,
} from 'lucide-react';
import type { CopyChannel, GatheringItemRecord, GatheringNodeInfo, MapModalRequest } from '../types';
import { formatEtWindows } from '../utils/eorzeaTime';
import { buildItemMapRequest } from '../utils/mapRequests';

interface ItemRowProps {
  item: GatheringItemRecord;
  checked: boolean;
  ownedFolkloreIds: Set<number>;
  sharedCredit?: 'MIN' | 'BTN' | null;
  onSetSharedCredit?: (id: number, job: 'MIN' | 'BTN') => void;
  onToggle: (id: number) => void;
  onCopyText: (text: string, label: string) => void;
  onOpenMap?: (req: MapModalRequest) => void;
  copyChannel?: CopyChannel;
  preferredZoneId?: number;
  deferred?: boolean;
}

const NODE_TYPE_LABELS: Record<number, string> = {
  0: '採掘',
  1: '碎石',
  2: '採伐',
  3: '割草',
};

export function ItemIcon({ src, alt, isMin }: { src: string; alt: string; isMin: boolean }) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border"
        style={{
          backgroundColor: isMin ? 'var(--accent-gold-dim)' : 'var(--accent-emerald-dim)',
          borderColor: 'var(--border-subtle)',
          color: isMin ? 'var(--accent-gold)' : 'var(--accent-emerald)',
        }}
      >
        {isMin ? <Pickaxe className="h-5 w-5" /> : <Leaf className="h-5 w-5" />}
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

function buildCoordText(item: GatheringItemRecord, node: GatheringNodeInfo, channel: CopyChannel = '/e'): string {
  const teleport = node.aetheryteTw ? ` 傳送:${node.aetheryteTw}` : '';
  const sub = node.subAreaNameTw ? `・${node.subAreaNameTw}` : '';
  const windowText = node.spawns.length > 0 ? ` ${formatEtWindows(node.spawns, node.duration)}` : '';
  return `${channel} ${item.nameTw} ${node.zoneNameTw}${sub} (${node.x}, ${node.y})${teleport}${windowText}`;
}

export function ItemRow({
  item,
  checked,
  ownedFolkloreIds,
  sharedCredit = null,
  onSetSharedCredit,
  onToggle,
  onCopyText,
  onOpenMap,
  copyChannel = '/e',
  preferredZoneId,
  deferred = true,
}: ItemRowProps) {
  const [expanded, setExpanded] = useState(false);

  const orderedNodes = preferredZoneId
    ? [...item.nodes].sort((a, b) => (a.zoneId === preferredZoneId ? -1 : b.zoneId === preferredZoneId ? 1 : 0))
    : item.nodes;

  const primaryNode = orderedNodes[0];
  const extraNodes = orderedNodes.slice(1);
  const isMinOnly = item.jobs.length === 1 && item.jobs[0] === 'MIN';
  const hasBook = item.folkloreBookId !== null && ownedFolkloreIds.has(item.folkloreBookId);

  return (
    <div
      className={`rounded-lg border px-2 py-2 transition-colors ${deferred ? 'deferred-row' : ''}`}
      style={{
        backgroundColor: checked ? 'rgba(52, 211, 153, 0.05)' : 'var(--bg-surface)',
        borderColor: checked ? 'rgba(52, 211, 153, 0.28)' : 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-2 sm:flex-nowrap">
        {/* Accessible Checkbox */}
        <label className="ff-check-label shrink-0" title={checked ? '標記為未採集' : '標記為已採集'}>
          <input
            type="checkbox"
            className={`ff-checkbox ${isMinOnly ? 'ff-checkbox--gold' : ''}`}
            checked={checked}
            onChange={() => onToggle(item.id)}
            aria-label={`${item.nameTw} ${checked ? '已採集' : '未採集'}`}
          />
        </label>

        <ItemIcon src={item.icon} alt={item.nameTw} isMin={item.jobs.includes('MIN')} />

        {/* Item Main Info */}
        <div className="min-w-[180px] flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span
              className={`font-semibold ${checked ? 'line-through opacity-65' : ''}`}
              style={{ color: 'var(--text-primary)' }}
            >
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
              className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors hover:border-[var(--accent-gold)] hover:text-[var(--accent-gold)]"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <Copy className="h-3 w-3" />
            </button>
            {item.stars > 0 && (
              <span className="text-xs font-bold" style={{ color: 'var(--accent-gold)' }}>
                {'★'.repeat(item.stars)}
              </span>
            )}
            <span className="tabular-nums text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Lv.{item.level}
            </span>
            <span
              className="ff-badge tabular-nums"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                color: 'var(--text-secondary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              {item.patch}
            </span>
          </div>

          {item.nameEn && (
            <div className="truncate text-xs" style={{ color: 'var(--text-muted)' }}>
              {item.nameEn}
              {item.sublimeBaseNameTw ? ` ・ 由「${item.sublimeBaseNameTw}」昇華` : ''}
            </div>
          )}

          {/* Badges */}
          <div className="mt-1 flex flex-wrap items-center gap-1">
            {item.jobs.includes('MIN') && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-gold-dim)', color: 'var(--accent-gold)' }}>
                採掘
              </span>
            )}
            {item.jobs.includes('BTN') && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-emerald-dim)', color: 'var(--accent-emerald)' }}>
                園藝
              </span>
            )}
            {!item.countsForAchievement && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-muted)' }}>
                不計入成就
              </span>
            )}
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
                      backgroundColor: 'var(--bg-canvas)',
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
            {item.tier === 1 && item.countsForAchievement && (
              <span className="ff-badge" style={{ backgroundColor: 'rgba(148, 163, 184, 0.14)', color: 'var(--text-secondary)' }}>
                普通
              </span>
            )}
            {item.isHidden && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
                <EyeOff className="h-3 w-3" /> 隱藏
              </span>
            )}
            {item.isTimed && !item.isEphemeral && !item.isFolklore && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                <Clock className="h-3 w-3" /> 未知限時
              </span>
            )}
            {item.isEphemeral && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                <Sparkles className="h-3 w-3" /> 限時精選
              </span>
            )}
            {item.isFolklore && (
              <span
                className="ff-badge"
                style={{
                  backgroundColor: hasBook ? 'var(--accent-emerald-dim)' : 'var(--accent-purple-dim)',
                  color: hasBook ? 'var(--accent-emerald)' : 'var(--accent-purple)',
                }}
              >
                <BookOpen className="h-3 w-3" />
                {item.folkloreBookNameTw || '傳承錄'}
                {hasBook ? ' (已擁有)' : ' (未購)'}
              </span>
            )}
            {item.isSublime && (
              <span className="ff-badge" style={{ backgroundColor: 'var(--accent-amber-dim)', color: 'var(--accent-amber)' }}>
                昇華
              </span>
            )}
            {item.noInGameCheckmark && (
              <span
                className="ff-badge"
                style={{ backgroundColor: 'var(--accent-rose-dim)', color: 'var(--accent-rose)' }}
                title="此素材於遊戲內採集筆記可能不會顯示綠色剔號，但若為單職專屬仍計入成就！"
              >
                <AlertTriangle className="h-3 w-3" /> 遊戲內無剔號
              </span>
            )}
          </div>
        </div>

        {/* Primary Location */}
        {primaryNode && (
          <div className="flex w-full items-center justify-between gap-2 border-t pt-2 sm:w-auto sm:min-w-[230px] sm:justify-end sm:border-t-0 sm:pt-0"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-left sm:text-right">
              <div className="flex flex-wrap items-center gap-1 text-xs font-medium sm:justify-end" style={{ color: 'var(--text-primary)' }}>
                <MapPin className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-blue)' }} />
                <span>{primaryNode.zoneNameTw}</span>
                {primaryNode.subAreaNameTw && (
                  <span style={{ color: 'var(--text-muted)' }}>・{primaryNode.subAreaNameTw}</span>
                )}
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  ({primaryNode.x}, {primaryNode.y})
                </span>
              </div>
              <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {NODE_TYPE_LABELS[primaryNode.type] ?? ''}
                {primaryNode.aetheryteTw ? ` ・ 傳送：${primaryNode.aetheryteTw}` : ''}
                {primaryNode.slot ? ` ・ 欄${primaryNode.slot}` : ''}
              </div>
              {primaryNode.spawns.length > 0 && (
                <div className="tabular-nums mt-0.5 text-[11px] font-medium" style={{ color: 'var(--accent-blue)' }}>
                  {formatEtWindows(primaryNode.spawns, primaryNode.duration)}
                </div>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1">
              {onOpenMap && primaryNode.mapId > 0 && (
                <button
                  type="button"
                  className="btn-surface px-2"
                  onClick={() => onOpenMap(buildItemMapRequest(item, primaryNode, copyChannel))}
                  title="在遊戲地圖上查看座標標記"
                  aria-label={`在地圖查看 ${item.nameTw}`}
                >
                  <MapIcon className="h-3.5 w-3.5" style={{ color: 'var(--accent-gold)' }} />
                </button>
              )}
              <button
                type="button"
                className="btn-surface px-2"
                onClick={() => onCopyText(buildCoordText(item, primaryNode, copyChannel), `${item.nameTw} 座標 (${copyChannel})`)}
                title="複製座標巨集文字"
                aria-label={`複製 ${item.nameTw} 座標`}
              >
                <Copy className="h-3.5 w-3.5" />
              </button>
              {extraNodes.length > 0 && (
                <button
                  type="button"
                  className="btn-surface px-2 text-xs"
                  onClick={() => setExpanded((v) => !v)}
                  title="查看其他採集點"
                  aria-expanded={expanded}
                >
                  +{extraNodes.length}
                  {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Extra Locations Disclosure */}
      {expanded && extraNodes.length > 0 && (
        <div
          className="mt-2 space-y-1.5 border-t pt-2 pl-2 sm:pl-12"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {extraNodes.map((n, idx) => (
            <div key={`${n.nodeId}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2" style={{ color: 'var(--text-secondary)' }}>
                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                  {n.zoneNameTw}
                  {n.subAreaNameTw && (
                    <span className="font-normal" style={{ color: 'var(--text-muted)' }}>・{n.subAreaNameTw}</span>
                  )}
                </span>
                <span className="tabular-nums">
                  ({n.x}, {n.y})
                </span>
                <span>{NODE_TYPE_LABELS[n.type] ?? ''}</span>
                {n.aetheryteTw && <span style={{ color: 'var(--text-muted)' }}>傳送：{n.aetheryteTw}</span>}
                {n.slot && <span style={{ color: 'var(--text-muted)' }}>欄{n.slot}</span>}
                {n.spawns.length > 0 && (
                  <span className="tabular-nums" style={{ color: 'var(--accent-blue)' }}>
                    {formatEtWindows(n.spawns, n.duration)}
                  </span>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {onOpenMap && n.mapId > 0 && (
                  <button
                    type="button"
                    className="btn-surface px-2 py-1 text-[11px]"
                    onClick={() => onOpenMap(buildItemMapRequest(item, n, copyChannel))}
                    title="在遊戲地圖上查看座標"
                  >
                    <MapIcon className="h-3 w-3" style={{ color: 'var(--accent-gold)' }} /> 地圖
                  </button>
                )}
                <button
                  type="button"
                  className="btn-surface px-2 py-1 text-[11px]"
                  onClick={() => onCopyText(buildCoordText(item, n, copyChannel), `${item.nameTw} 座標 (${copyChannel})`)}
                >
                  <Copy className="h-3 w-3" /> 複製
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
