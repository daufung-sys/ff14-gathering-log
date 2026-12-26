import type {
  CopyChannel,
  FishingDataset,
  FishingSpotRecord,
  FishRecord,
  FishSourceInfo,
  GatheringItemRecord,
  GatheringJob,
  GatheringNodeInfo,
  MapModalRequest,
  MapPinEntry,
} from '../types';
import { formatEtWindows } from './eorzeaTime';

const NODE_TYPE_LABELS: Record<number, string> = {
  0: '採掘',
  1: '碎石',
  2: '採伐',
  3: '割草',
};

function gatherKind(node: GatheringNodeInfo): 'MIN' | 'BTN' {
  return node.type === 0 || node.type === 1 ? 'MIN' : 'BTN';
}

function gatherPinSubtitle(node: GatheringNodeInfo): string {
  const parts: string[] = [];
  const typeLabel = NODE_TYPE_LABELS[node.type];
  if (typeLabel) parts.push(typeLabel);
  if (node.subAreaNameTw) parts.push(node.subAreaNameTw);
  if (node.aetheryteTw) parts.push(`傳送:${node.aetheryteTw}`);
  if (node.slot) parts.push(`欄${node.slot}`);
  if (node.spawns.length > 0) parts.push(formatEtWindows(node.spawns, node.duration));
  return parts.join('・');
}

function buildGatherCopyText(
  item: GatheringItemRecord,
  node: GatheringNodeInfo,
  channel: CopyChannel
): string {
  const teleport = node.aetheryteTw ? ` 傳送:${node.aetheryteTw}` : '';
  const sub = node.subAreaNameTw ? `・${node.subAreaNameTw}` : '';
  const windowText = node.spawns.length > 0 ? ` ${formatEtWindows(node.spawns, node.duration)}` : '';
  return `${channel} ${item.nameTw} ${node.zoneNameTw}${sub} (${node.x}, ${node.y})${teleport}${windowText}`;
}

function formatSpotShort(spot: FishingSpotRecord): string {
  if (!spot.nameTw || spot.nameTw === spot.zoneNameTw) return spot.zoneNameTw;
  return `${spot.zoneNameTw}・${spot.nameTw}`;
}

function fishPinSubtitle(
  spot: FishingSpotRecord,
  src: FishSourceInfo | undefined,
  dataset: FishingDataset
): string {
  const parts: string[] = [spot.nameTw || spot.zoneNameTw];
  if (spot.aetheryteTw) parts.push(`傳送:${spot.aetheryteTw}`);
  if (src?.baitId) {
    const bait = dataset.baits[src.baitId];
    if (bait) parts.push(bait.isFish ? `以小釣大:${bait.nameTw}` : `餌:${bait.nameTw}`);
  }
  if (src?.spawn !== undefined && src.durationHours) {
    parts.push(formatEtWindows([src.spawn], src.durationHours * 60));
  }
  return parts.join('・');
}

function buildFishCopyText(
  fish: FishRecord,
  spot: FishingSpotRecord,
  src: FishSourceInfo | undefined,
  dataset: FishingDataset,
  channel: CopyChannel
): string {
  const spotLabel = formatSpotShort(spot);
  const tp = spot.aetheryteTw ? ` 傳送:${spot.aetheryteTw}` : '';
  const bait = src?.baitId ? ` 魚餌:${dataset.baits[src.baitId]?.nameTw ?? ''}` : '';
  const win =
    src?.spawn !== undefined && src.durationHours
      ? ` ${formatEtWindows([src.spawn], src.durationHours * 60)}`
      : '';
  return `${channel} ${fish.nameTw} ${spotLabel} (${spot.x}, ${spot.y})${tp}${bait}${win}`;
}

export function buildItemMapRequest(
  item: GatheringItemRecord,
  preferredNode: GatheringNodeInfo,
  channel: CopyChannel
): MapModalRequest {
  const byMap = new Map<number, { nameTw: string; pins: MapPinEntry[] }>();
  for (const n of item.nodes) {
    if (n.mapId <= 0) continue;
    if (!byMap.has(n.mapId)) byMap.set(n.mapId, { nameTw: n.zoneNameTw, pins: [] });
    byMap.get(n.mapId)!.pins.push({
      id: `item:${item.id}:${n.nodeId}`,
      itemId: item.id,
      kind: gatherKind(n),
      title: item.nameTw,
      subtitle: gatherPinSubtitle(n),
      x: n.x,
      y: n.y,
      isTimed: n.spawns.length > 0,
      copyText: buildGatherCopyText(item, n, channel),
      copyLabel: `${item.nameTw} 座標 (${channel})`,
      highlight: n.nodeId === preferredNode.nodeId && n.mapId === preferredNode.mapId,
    });
  }

  const primary = byMap.get(preferredNode.mapId);
  const altMaps =
    byMap.size > 1
      ? [...byMap.entries()].map(([mapId, g]) => ({
          mapId,
          nameTw: g.nameTw,
          pins: g.pins,
        }))
      : undefined;

  return {
    mode: 'single',
    mapId: preferredNode.mapId,
    title: item.nameTw,
    subtitle: `${preferredNode.zoneNameTw}${preferredNode.subAreaNameTw ? `・${preferredNode.subAreaNameTw}` : ''} (${preferredNode.x}, ${preferredNode.y})`,
    pins: primary?.pins ?? [],
    altMaps,
  };
}

export function buildFishMapRequest(
  fish: FishRecord,
  preferredSpot: FishingSpotRecord,
  dataset: FishingDataset,
  spotById: Map<number, FishingSpotRecord>,
  channel: CopyChannel
): MapModalRequest {
  const byMap = new Map<number, { nameTw: string; pins: MapPinEntry[] }>();
  const seenSpot = new Set<number>();

  for (const src of fish.sources) {
    if (seenSpot.has(src.spotId)) continue;
    seenSpot.add(src.spotId);
    const sp = spotById.get(src.spotId);
    if (!sp || sp.mapId <= 0) continue;
    if (!byMap.has(sp.mapId)) byMap.set(sp.mapId, { nameTw: sp.zoneNameTw, pins: [] });
    byMap.get(sp.mapId)!.pins.push({
      id: `fish:${fish.id}:${sp.id}`,
      itemId: fish.id,
      kind: 'FSH',
      title: fish.nameTw,
      subtitle: fishPinSubtitle(sp, src, dataset),
      x: sp.x,
      y: sp.y,
      isTimed: src.spawn !== undefined && Boolean(src.durationHours),
      copyText: buildFishCopyText(fish, sp, src, dataset, channel),
      copyLabel: `${fish.nameTw} 座標 (${channel})`,
      highlight: sp.id === preferredSpot.id,
    });
  }

  // Fallback if fish has spotIds without source entries
  if (byMap.size === 0 && preferredSpot.mapId > 0) {
    byMap.set(preferredSpot.mapId, {
      nameTw: preferredSpot.zoneNameTw,
      pins: [
        {
          id: `fish:${fish.id}:${preferredSpot.id}`,
          itemId: fish.id,
          kind: 'FSH',
          title: fish.nameTw,
          subtitle: fishPinSubtitle(preferredSpot, undefined, dataset),
          x: preferredSpot.x,
          y: preferredSpot.y,
          isTimed: fish.isTimed,
          copyText: buildFishCopyText(fish, preferredSpot, undefined, dataset, channel),
          copyLabel: `${fish.nameTw} 座標 (${channel})`,
          highlight: true,
        },
      ],
    });
  }

  const primary = byMap.get(preferredSpot.mapId);
  const altMaps =
    byMap.size > 1
      ? [...byMap.entries()].map(([mapId, g]) => ({
          mapId,
          nameTw: g.nameTw,
          pins: g.pins,
        }))
      : undefined;

  return {
    mode: 'single',
    mapId: preferredSpot.mapId,
    title: fish.nameTw,
    subtitle: `${formatSpotShort(preferredSpot)} (${preferredSpot.x}, ${preferredSpot.y})`,
    pins: primary?.pins ?? [],
    altMaps,
  };
}

export function buildSpotMapRequest(
  spot: FishingSpotRecord,
  fishes: FishRecord[],
  dataset: FishingDataset,
  channel: CopyChannel
): MapModalRequest {
  const pins: MapPinEntry[] = fishes.map((fish) => {
    const src = fish.sources.find((s) => s.spotId === spot.id) ?? fish.sources[0];
    return {
      id: `spot:${spot.id}:${fish.id}`,
      itemId: fish.id,
      kind: 'FSH',
      title: fish.nameTw,
      subtitle: fishPinSubtitle(spot, src, dataset),
      x: spot.x,
      y: spot.y,
      isTimed: src?.spawn !== undefined && Boolean(src?.durationHours),
      copyText: buildFishCopyText(fish, spot, src, dataset, channel),
      copyLabel: `${fish.nameTw} 座標 (${channel})`,
      highlight: true,
    };
  });

  return {
    mode: 'single',
    mapId: spot.mapId,
    title: formatSpotShort(spot),
    subtitle: `(${spot.x}, ${spot.y}) ・ 共 ${fishes.length} 種`,
    pins,
  };
}

export function buildZoneMapRequest(
  zoneNameTw: string,
  mapId: number,
  items: GatheringItemRecord[],
  spots: Array<{ spot: FishingSpotRecord; fishes: FishRecord[] }>,
  fishingDataset: FishingDataset,
  channel: CopyChannel,
  jobFilter: 'ALL' | GatheringJob = 'ALL'
): MapModalRequest {
  const pins: MapPinEntry[] = [];
  const seenGatherKeys = new Set<string>();

  for (const item of items) {
    for (const n of item.nodes) {
      if (n.mapId !== mapId) continue;
      const kind = gatherKind(n);
      if ((jobFilter === 'MIN' || jobFilter === 'BTN') && kind !== jobFilter) continue;
      const key = `zone-g:${item.id}:${n.nodeId}`;
      if (seenGatherKeys.has(key)) continue;
      seenGatherKeys.add(key);
      pins.push({
        id: key,
        itemId: item.id,
        kind,
        title: item.nameTw,
        subtitle: gatherPinSubtitle(n),
        x: n.x,
        y: n.y,
        isTimed: n.spawns.length > 0,
        copyText: buildGatherCopyText(item, n, channel),
        copyLabel: `${item.nameTw} 座標 (${channel})`,
      });
    }
  }

  for (const { spot, fishes } of spots) {
    if (spot.mapId !== mapId) continue;
    for (const fish of fishes) {
      const src = fish.sources.find((s) => s.spotId === spot.id) ?? fish.sources[0];
      pins.push({
        id: `zone-f:${spot.id}:${fish.id}`,
        itemId: fish.id,
        kind: 'FSH',
        title: fish.nameTw,
        subtitle: fishPinSubtitle(spot, src, fishingDataset),
        x: spot.x,
        y: spot.y,
        isTimed: src?.spawn !== undefined && Boolean(src?.durationHours),
        copyText: buildFishCopyText(fish, spot, src, fishingDataset, channel),
        copyLabel: `${fish.nameTw} 座標 (${channel})`,
      });
    }
  }

  return {
    mode: 'zone',
    mapId,
    title: `${zoneNameTw} — 地圖總覽`,
    subtitle: `礦草 ${items.length} 項・釣場 ${spots.length} 個`,
    pins,
  };
}
