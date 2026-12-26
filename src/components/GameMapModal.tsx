import { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, Copy, Map as MapIcon, MapPin, Navigation, X, ZoomIn, ZoomOut } from 'lucide-react';
import type { MapMetaRecord, MapModalRequest, MapPinEntry } from '../types';
import { gameCoordToPercent, getMapImageUrls, percentToGameCoord } from '../utils/mapCoords';

interface GameMapModalProps {
  request: MapModalRequest | null;
  mapsById: Record<string, MapMetaRecord>;
  checkedSet: Set<number>;
  onClose: () => void;
  onToggleItem: (id: number, sourceJob?: 'MIN' | 'BTN') => void;
  onCopyText: (text: string, label: string) => void;
}

interface PinCluster {
  key: string;
  x: number;
  y: number;
  entries: MapPinEntry[];
  kinds: Set<'MIN' | 'BTN' | 'FSH'>;
  hasHighlight: boolean;
  hasTimed: boolean;
  uncheckedCount: number;
}

function clusterColor(cluster: PinCluster): { bg: string; border: string; text: string } {
  if (cluster.uncheckedCount === 0) {
    return {
      bg: 'rgba(16, 185, 129, 0.28)',
      border: '#34d399',
      text: '#ecfdf5',
    };
  }
  const hasMin = cluster.kinds.has('MIN');
  const hasBtn = cluster.kinds.has('BTN');
  const hasFsh = cluster.kinds.has('FSH');
  if (hasFsh && !hasMin && !hasBtn) {
    return { bg: 'rgba(14, 165, 233, 0.92)', border: '#bae6fd', text: '#082f49' };
  }
  if (hasMin && !hasBtn && !hasFsh) {
    return { bg: 'rgba(229, 184, 75, 0.95)', border: '#fef08a', text: '#1c1917' };
  }
  if (hasBtn && !hasMin && !hasFsh) {
    return { bg: 'rgba(52, 211, 153, 0.94)', border: '#a7f3d0', text: '#064e3b' };
  }
  return { bg: 'rgba(245, 158, 11, 0.95)', border: '#fde68a', text: '#1c1917' };
}

function buildClusters(pins: MapPinEntry[], checkedSet: Set<number>): PinCluster[] {
  const clusters: PinCluster[] = [];
  for (const pin of pins) {
    const existing = clusters.find((c) => Math.hypot(c.x - pin.x, c.y - pin.y) <= 0.45);
    if (existing) {
      existing.entries.push(pin);
      existing.kinds.add(pin.kind);
      if (pin.highlight) existing.hasHighlight = true;
      if (pin.isTimed) existing.hasTimed = true;
      if (!checkedSet.has(pin.itemId)) existing.uncheckedCount++;
    } else {
      clusters.push({
        key: `${pin.x.toFixed(1)},${pin.y.toFixed(1)}`,
        x: pin.x,
        y: pin.y,
        entries: [pin],
        kinds: new Set([pin.kind]),
        hasHighlight: Boolean(pin.highlight),
        hasTimed: Boolean(pin.isTimed),
        uncheckedCount: checkedSet.has(pin.itemId) ? 0 : 1,
      });
    }
  }
  return clusters;
}

const ZOOM_LEVELS = [1, 1.5, 2] as const;

export function GameMapModal({
  request,
  mapsById,
  checkedSet,
  onClose,
  onToggleItem,
  onCopyText,
}: GameMapModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [activeMapId, setActiveMapId] = useState<number>(0);
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const [onlyUnchecked, setOnlyUnchecked] = useState<boolean>(true);
  const [showAetherytes, setShowAetherytes] = useState<boolean>(true);
  const [visibleKinds, setVisibleKinds] = useState<Record<'MIN' | 'BTN' | 'FSH', boolean>>({
    MIN: true,
    BTN: true,
    FSH: true,
  });
  const [selectedClusterKey, setSelectedClusterKey] = useState<string | null>(null);
  const [imgAttempt, setImgAttempt] = useState<number>(0);
  const [hoverCoord, setHoverCoord] = useState<{ x: number; y: number } | null>(null);

  // Sync dialog open/close and reset view state on new request
  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (request) {
      setActiveMapId(request.mapId);
      setZoomIdx(0);
      setOnlyUnchecked(request.mode === 'zone');
      setShowAetherytes(true);
      setVisibleKinds({ MIN: true, BTN: true, FSH: true });
      setSelectedClusterKey(null);
      setImgAttempt(0);
      setHoverCoord(null);
      if (!el.open) el.showModal();
    } else if (el.open) {
      el.close();
    }
  }, [request]);

  // Reset image fallback index when switching map tab
  useEffect(() => {
    setImgAttempt(0);
    setHoverCoord(null);
    setSelectedClusterKey(null);
  }, [activeMapId]);

  // Fallback backdrop click dismissal for browsers without closedBy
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

  const currentMapMeta = mapsById[String(activeMapId)] ?? null;
  const imageUrls = useMemo(
    () => (currentMapMeta ? getMapImageUrls(currentMapMeta.path) : []),
    [currentMapMeta]
  );
  const currentImgUrl = imgAttempt < imageUrls.length ? imageUrls[imgAttempt] : null;

  const activePins = useMemo(() => {
    if (!request) return [];
    if (request.altMaps) {
      const match = request.altMaps.find((m) => m.mapId === activeMapId);
      if (match) return match.pins;
    }
    return request.pins;
  }, [request, activeMapId]);

  const availableKinds = useMemo(() => {
    const set = new Set<'MIN' | 'BTN' | 'FSH'>();
    for (const p of activePins) set.add(p.kind);
    return set;
  }, [activePins]);

  const filteredPins = useMemo(() => {
    return activePins.filter((p) => {
      if (!visibleKinds[p.kind]) return false;
      if (request?.mode === 'zone' && onlyUnchecked && checkedSet.has(p.itemId)) return false;
      return true;
    });
  }, [activePins, visibleKinds, request?.mode, onlyUnchecked, checkedSet]);

  const clusters = useMemo(() => buildClusters(filteredPins, checkedSet), [filteredPins, checkedSet]);

  const selectedCluster = useMemo(() => {
    if (clusters.length === 0) return null;
    if (selectedClusterKey) {
      const found = clusters.find((c) => c.key === selectedClusterKey);
      if (found) return found;
    }
    return clusters.find((c) => c.hasHighlight) ?? clusters.find((c) => c.uncheckedCount > 0) ?? clusters[0];
  }, [clusters, selectedClusterKey]);

  const zoom = ZOOM_LEVELS[zoomIdx];
  const sizeFactor = currentMapMeta?.sizeFactor ?? 100;

  const handleClose = () => {
    const el = dialogRef.current;
    if (el) el.returnValue = '';
    onClose();
  };

  const handleMapMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pctX = Math.max(0, Math.min(100, ((e.clientX - rect.left) / rect.width) * 100));
    const pctY = Math.max(0, Math.min(100, ((e.clientY - rect.top) / rect.height) * 100));
    setHoverCoord({
      x: percentToGameCoord(pctX, sizeFactor),
      y: percentToGameCoord(pctY, sizeFactor),
    });
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby="game-map-modal-title"
      className="ff-dialog"
      style={{ maxWidth: '1040px', width: '96vw' }}
      onClose={handleClose}
    >
      {request && (
        <div className="flex max-h-[90vh] flex-col">
          {/* Header */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="min-w-0">
              <h1 id="game-map-modal-title" className="flex items-center gap-2 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                <MapIcon className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-gold)' }} />
                <span className="truncate">{request.title}</span>
                {currentMapMeta?.nameTw && (
                  <span className="ff-badge" style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-secondary)' }}>
                    {currentMapMeta.nameTw}
                  </span>
                )}
              </h1>
              {request.subtitle && (
                <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--text-muted)' }}>
                  {request.subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              className="btn-surface px-2"
              onClick={() => dialogRef.current?.close()}
              aria-label="關閉地圖"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Alt map tabs (when item/fish exists on multiple maps) */}
          {request.altMaps && request.altMaps.length > 1 && (
            <div
              className="flex flex-wrap items-center gap-1.5 border-b px-4 py-2 text-xs"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-canvas)' }}
            >
              <span style={{ color: 'var(--text-muted)' }}>切換地圖：</span>
              {request.altMaps.map((m) => {
                const active = m.mapId === activeMapId;
                return (
                  <button
                    key={m.mapId}
                    type="button"
                    onClick={() => setActiveMapId(m.mapId)}
                    className="cursor-pointer rounded-md border px-2.5 py-1 font-medium transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-gold)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-gold-dim)' : 'var(--bg-surface)',
                      color: active ? 'var(--accent-gold)' : 'var(--text-secondary)',
                    }}
                  >
                    {m.nameTw} ({m.pins.length})
                  </button>
                );
              })}
            </div>
          )}

          {/* Toolbar */}
          <div
            className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-elevated)' }}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              {request.mode === 'zone' && (
                <label
                  className="ff-check-label ff-check-label-text rounded-md border px-2 py-0.5 text-xs font-medium"
                  style={{
                    minBlockSize: '28px',
                    borderColor: onlyUnchecked ? 'rgba(52, 211, 153, 0.45)' : 'var(--border-subtle)',
                    backgroundColor: onlyUnchecked ? 'var(--accent-emerald-dim)' : 'var(--bg-canvas)',
                    color: onlyUnchecked ? 'var(--accent-emerald)' : 'var(--text-muted)',
                  }}
                >
                  <input
                    type="checkbox"
                    className="ff-checkbox"
                    style={{ inlineSize: '0.9rem', height: '0.9rem' }}
                    checked={onlyUnchecked}
                    onChange={(e) => setOnlyUnchecked(e.target.checked)}
                  />
                  <span>僅未完成</span>
                </label>
              )}

              {(
                [
                  { kind: 'MIN', label: '採掘', activeColor: 'var(--accent-gold)', activeBg: 'var(--accent-gold-dim)' },
                  { kind: 'BTN', label: '園藝', activeColor: 'var(--accent-emerald)', activeBg: 'var(--accent-emerald-dim)' },
                  { kind: 'FSH', label: '釣魚', activeColor: 'var(--accent-sky)', activeBg: 'var(--accent-sky-dim)' },
                ] as const
              )
                .filter((x) => availableKinds.has(x.kind))
                .map((x) => {
                  const active = visibleKinds[x.kind];
                  return (
                    <button
                      key={x.kind}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setVisibleKinds((p) => ({ ...p, [x.kind]: !p[x.kind] }))}
                      className="cursor-pointer rounded-md border px-2 py-1 font-medium transition-colors"
                      style={{
                        borderColor: active ? x.activeColor : 'var(--border-subtle)',
                        backgroundColor: active ? x.activeBg : 'var(--bg-canvas)',
                        color: active ? x.activeColor : 'var(--text-muted)',
                      }}
                    >
                      {x.label}
                    </button>
                  );
                })}

              {(currentMapMeta?.aetherytes.length ?? 0) > 0 && (
                <button
                  type="button"
                  aria-pressed={showAetherytes}
                  onClick={() => setShowAetherytes((v) => !v)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors"
                  style={{
                    borderColor: showAetherytes ? 'rgba(56, 189, 248, 0.5)' : 'var(--border-subtle)',
                    backgroundColor: showAetherytes ? 'var(--accent-sky-dim)' : 'var(--bg-canvas)',
                    color: showAetherytes ? 'var(--accent-sky)' : 'var(--text-muted)',
                  }}
                >
                  <Navigation className="h-3 w-3" />
                  主水晶
                </button>
              )}

              <span className="tabular-nums ml-1" style={{ color: 'var(--text-muted)' }}>
                標記 {clusters.length} 點（{filteredPins.length} 項）
              </span>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                className="btn-surface px-2 py-1"
                disabled={zoomIdx === 0}
                onClick={() => setZoomIdx((z) => Math.max(0, z - 1))}
                aria-label="縮小地圖"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums min-w-[38px] text-center font-semibold" style={{ color: 'var(--text-primary)' }}>
                {zoom}×
              </span>
              <button
                type="button"
                className="btn-surface px-2 py-1"
                disabled={zoomIdx === ZOOM_LEVELS.length - 1}
                onClick={() => setZoomIdx((z) => Math.min(ZOOM_LEVELS.length - 1, z + 1))}
                aria-label="放大地圖"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Body: Map Canvas + Inspector Panel */}
          <div className="grid min-h-0 flex-1 overflow-hidden md:grid-cols-[minmax(0,1fr)_310px]">
            {/* Scrollable Map Canvas */}
            <div className="relative min-h-0 overflow-hidden" style={{ backgroundColor: '#090d14' }}>
              <div className="h-full w-full overflow-auto p-3">
                <div
                  className="relative mx-auto aspect-square select-none overflow-hidden rounded-lg border shadow-lg"
                  style={{
                    width: `${zoom * 100}%`,
                    maxWidth: zoom === 1 ? '560px' : undefined,
                    borderColor: 'var(--border-strong)',
                    backgroundColor: '#121a26',
                  }}
                  onMouseMove={handleMapMouseMove}
                  onMouseLeave={() => setHoverCoord(null)}
                >
                {/* Map image or fallback coordinate grid */}
                {currentImgUrl ? (
                  <img
                    src={currentImgUrl}
                    alt={currentMapMeta?.nameTw || request.title}
                    draggable={false}
                    onError={() => setImgAttempt((i) => i + 1)}
                    className="block h-full w-full object-cover"
                  />
                ) : (
                  <div
                    className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs"
                    style={{
                      color: 'var(--text-muted)',
                      backgroundImage:
                        'linear-gradient(to right, rgba(148,163,184,0.12) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.12) 1px, transparent 1px)',
                      backgroundSize: '12.5% 12.5%',
                    }}
                  >
                    <MapPin className="h-6 w-6 opacity-50" />
                    <span>{currentMapMeta?.path ? '地圖底圖暫時無法載入（顯示座標網格）' : '此區域無獨立遊戲地圖（例如出海垂釣）'}</span>
                  </div>
                )}

                {/* Aetheryte crystal markers */}
                {showAetherytes &&
                  currentMapMeta?.aetherytes.map((a) => {
                    const left = gameCoordToPercent(a.x, sizeFactor);
                    const top = gameCoordToPercent(a.y, sizeFactor);
                    return (
                      <div
                        key={a.id}
                        className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2"
                        style={{ left: `${left}%`, top: `${top}%` }}
                      >
                        <div className="flex flex-col items-center">
                          <span
                            className="inline-block h-3.5 w-3.5 rotate-45 rounded-[2px] border-2 shadow-md"
                            style={{
                              backgroundColor: '#38bdf8',
                              borderColor: '#f0f9ff',
                              boxShadow: '0 0 8px rgba(56, 189, 248, 0.8)',
                            }}
                          />
                          <span
                            className="mt-0.5 whitespace-nowrap rounded px-1 py-px text-[10px] font-bold shadow"
                            style={{
                              backgroundColor: 'rgba(9, 13, 20, 0.82)',
                              color: '#e0f2fe',
                            }}
                          >
                            {a.nameTw}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                {/* Gathering & Fishing Cluster Pins */}
                {clusters.map((cluster) => {
                  const left = gameCoordToPercent(cluster.x, sizeFactor);
                  const top = gameCoordToPercent(cluster.y, sizeFactor);
                  const colors = clusterColor(cluster);
                  const isSelected = selectedCluster?.key === cluster.key;
                  const count = cluster.entries.length;
                  return (
                    <button
                      key={cluster.key}
                      type="button"
                      onClick={() => setSelectedClusterKey(cluster.key)}
                      title={`${cluster.entries.map((e) => e.title).slice(0, 4).join('、')}${count > 4 ? '…' : ''} (${cluster.x}, ${cluster.y})`}
                      aria-label={`標記 (${cluster.x}, ${cluster.y}) 共 ${count} 項`}
                      className="absolute z-20 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 text-[10px] font-extrabold shadow-lg transition-transform hover:scale-125"
                      style={{
                        left: `${left}%`,
                        top: `${top}%`,
                        width: isSelected ? '26px' : count > 1 ? '22px' : '18px',
                        height: isSelected ? '26px' : count > 1 ? '22px' : '18px',
                        backgroundColor: colors.bg,
                        borderColor: isSelected ? '#ffffff' : colors.border,
                        color: colors.text,
                        zIndex: isSelected ? 35 : cluster.hasHighlight ? 30 : 20,
                        boxShadow: isSelected
                          ? '0 0 0 4px rgba(255,255,255,0.4), 0 0 14px rgba(229,184,75,0.9)'
                          : cluster.hasHighlight || cluster.hasTimed
                            ? `0 0 0 3px ${colors.bg}66`
                            : '0 2px 6px rgba(0,0,0,0.65)',
                      }}
                    >
                      {(cluster.hasHighlight || cluster.hasTimed) && (
                        <span
                          className="pointer-events-none absolute inset-0 animate-ping rounded-full opacity-55"
                          style={{ backgroundColor: colors.bg }}
                        />
                      )}
                      <span className="relative z-10">{count > 1 ? count : ''}</span>
                    </button>
                  );
                })}
                </div>
              </div>

              {/* Live cursor coordinate HUD (pinned to viewport regardless of zoom/scroll) */}
              {hoverCoord && (
                <div
                  className="pointer-events-none absolute bottom-4 left-4 z-40 inline-flex items-center gap-1 rounded border px-2 py-0.5 tabular-nums text-[11px] font-semibold shadow-md"
                  style={{
                    backgroundColor: 'rgba(9, 13, 20, 0.88)',
                    borderColor: 'var(--border-strong)',
                    color: 'var(--text-primary)',
                  }}
                >
                  X: {hoverCoord.x.toFixed(1)}, Y: {hoverCoord.y.toFixed(1)}
                </div>
              )}
            </div>

            {/* Pin Inspector Side Panel */}
            <aside
              className="flex max-h-[260px] flex-col overflow-y-auto border-t p-3 md:max-h-none md:border-t-0 md:border-l"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              {selectedCluster ? (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      選中位置
                      <span className="tabular-nums ml-1.5 font-mono" style={{ color: 'var(--accent-gold)' }}>
                        ({selectedCluster.x}, {selectedCluster.y})
                      </span>
                    </div>
                    <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {selectedCluster.entries.length} 項
                    </span>
                  </div>

                  <div className="space-y-2">
                    {selectedCluster.entries.map((entry) => {
                      const isDone = checkedSet.has(entry.itemId);
                      const kindLabel = entry.kind === 'MIN' ? '採掘' : entry.kind === 'BTN' ? '園藝' : '漁師';
                      const kindColor =
                        entry.kind === 'MIN'
                          ? 'var(--accent-gold)'
                          : entry.kind === 'BTN'
                            ? 'var(--accent-emerald)'
                            : 'var(--accent-sky)';
                      const kindBg =
                        entry.kind === 'MIN'
                          ? 'var(--accent-gold-dim)'
                          : entry.kind === 'BTN'
                            ? 'var(--accent-emerald-dim)'
                            : 'var(--accent-sky-dim)';

                      return (
                        <div
                          key={entry.id}
                          className="rounded-lg border p-2.5 text-xs"
                          style={{
                            borderColor: isDone ? 'rgba(52, 211, 153, 0.35)' : 'var(--border-subtle)',
                            backgroundColor: isDone ? 'rgba(52, 211, 153, 0.06)' : 'var(--bg-canvas)',
                          }}
                        >
                          <div className="flex items-start gap-2">
                            <label className="ff-check-label -mt-1 -ml-1.5 shrink-0">
                              <input
                                type="checkbox"
                                className={`ff-checkbox ${
                                  entry.kind === 'MIN'
                                    ? 'ff-checkbox--gold'
                                    : entry.kind === 'FSH'
                                      ? 'ff-checkbox--sky'
                                      : ''
                                }`}
                                checked={isDone}
                                onChange={() =>
                                  onToggleItem(entry.itemId, entry.kind === 'FSH' ? undefined : entry.kind)
                                }
                                aria-label={`${entry.title} ${isDone ? '已完成' : '未完成'}`}
                              />
                            </label>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`font-semibold ${isDone ? 'line-through opacity-60' : ''}`}
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  {entry.title}
                                </span>
                                <span className="ff-badge" style={{ backgroundColor: kindBg, color: kindColor }}>
                                  {kindLabel}
                                </span>
                                {entry.isTimed && (
                                  <span className="ff-badge" style={{ backgroundColor: 'var(--accent-blue-dim)', color: 'var(--accent-blue)' }}>
                                    <Clock className="h-3 w-3" /> 限時
                                  </span>
                                )}
                              </div>
                              {entry.subtitle && (
                                <div className="mt-1 text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                                  {entry.subtitle}
                                </div>
                              )}
                            </div>
                            <button
                              type="button"
                              className="btn-surface shrink-0 px-1.5 py-1"
                              onClick={() => onCopyText(entry.copyText, entry.copyLabel)}
                              title="複製座標巨集"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  目前篩選條件下此地圖沒有可顯示的標記。
                </div>
              )}

              {/* Zone mode: quick cluster list */}
              {request.mode === 'zone' && clusters.length > 1 && (
                <div className="mt-4 border-t pt-3" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="mb-2 text-[11px] font-bold tracking-wide uppercase" style={{ color: 'var(--text-muted)' }}>
                    本圖所有標記點 ({clusters.length})
                  </div>
                  <div className="space-y-1">
                    {clusters.map((c) => {
                      const active = selectedCluster?.key === c.key;
                      const colors = clusterColor(c);
                      return (
                        <button
                          key={c.key}
                          type="button"
                          onClick={() => setSelectedClusterKey(c.key)}
                          className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors hover:bg-[var(--bg-hover)]"
                          style={{
                            borderColor: active ? 'var(--accent-gold)' : 'transparent',
                            backgroundColor: active ? 'var(--accent-gold-dim)' : 'var(--bg-canvas)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: colors.bg }}
                            />
                            <span className="truncate">
                              {c.entries[0].title}
                              {c.entries.length > 1 ? ` 等 ${c.entries.length} 項` : ''}
                            </span>
                          </span>
                          <span className="tabular-nums shrink-0 font-mono" style={{ color: 'var(--text-muted)' }}>
                            ({c.x}, {c.y})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </aside>
          </div>
        </div>
      )}
    </dialog>
  );
}
