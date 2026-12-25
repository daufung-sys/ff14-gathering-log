import type { FishingSpotRecord } from '../types';

export interface FishingRegionDef {
  id: string;
  name: string;
  mapIds: number[];
}

export const FISHING_REGIONS: FishingRegionDef[] = [
  { id: 'la-noscea', name: '拉諾西亞', mapIds: [11, 12, 15, 16, 17, 18, 19, 30, 72] },
  { id: 'black-shroud', name: '黑衣森林', mapIds: [2, 3, 4, 5, 6, 7, 82] },
  { id: 'thanalan', name: '薩納蘭', mapIds: [20, 21, 22, 23, 24, 83] },
  { id: 'coerthas', name: '庫爾札斯', mapIds: [53, 211] },
  { id: 'mor-dhona', name: '摩杜納', mapIds: [25] },
  { id: 'abalathia', name: '阿巴拉提亞', mapIds: [215, 216, 584] },
  { id: 'dravania', name: '德拉瓦尼亞', mapIds: [212, 213, 214] },
  { id: 'gyr-abania', name: '基拉巴尼亞', mapIds: [366, 367, 368, 369] },
  { id: 'othard', name: '奧薩德', mapIds: [371, 354, 372] },
  { id: 'far-east', name: '遠東之國', mapIds: [370, 364] },
  { id: 'norvrandt', name: '諾弗蘭特', mapIds: [497, 498, 491, 492, 493, 494, 495, 496] },
  { id: 'northern-empty', name: '北洋地域', mapIds: [693, 695] },
  { id: 'ilsabard', name: '伊爾薩巴德', mapIds: [694, 696, 697] },
  { id: 'edge-of-universe', name: '星外天域', mapIds: [698, 699] },
  { id: 'ancient-world', name: '古代世界', mapIds: [700] },
  { id: 'yok-tural', name: '尤卡圖拉爾', mapIds: [855, 857, 858, 859] },
  { id: 'xak-tural', name: '薩卡圖拉爾', mapIds: [856, 860, 861] },
  { id: 'unlost-world', name: '無失世界', mapIds: [862] },
  { id: 'ocean-fishing', name: '出海垂釣', mapIds: [] },
];

const OCEAN_REGION_ORDER = FISHING_REGIONS.length - 1;
const MAP_TO_REGION = new Map<number, { regionId: string; regionName: string; regionOrder: number; mapOrder: number }>();

FISHING_REGIONS.forEach((reg, regionOrder) => {
  reg.mapIds.forEach((mapId, mapOrder) => {
    MAP_TO_REGION.set(mapId, {
      regionId: reg.id,
      regionName: reg.name,
      regionOrder,
      mapOrder,
    });
  });
});

export function getRegionForSpot(spot: FishingSpotRecord): {
  regionId: string;
  regionName: string;
  regionOrder: number;
  mapOrder: number;
} {
  if (spot.kind === 'ocean') {
    return {
      regionId: 'ocean-fishing',
      regionName: '出海垂釣',
      regionOrder: OCEAN_REGION_ORDER,
      mapOrder: 0,
    };
  }
  const hit = MAP_TO_REGION.get(spot.mapId);
  if (hit) return hit;
  return {
    regionId: 'other',
    regionName: '其他區域',
    regionOrder: 99,
    mapOrder: spot.mapId,
  };
}
