import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(__dirname, '../src/data/fishing-data.json');

const TC_BASE = 'https://raw.githubusercontent.com/ffxiv-teamcraft/ffxiv-teamcraft/staging/libs/data/src/lib/json';
const DM_BASE = 'https://raw.githubusercontent.com/thewakingsands/ffxiv-datamining-tc/main';
const ICON_ORIGIN = 'https://v2.xivapi.com';

async function fetchJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch JSON ${url}: HTTP ${res.status}`);
  return res.json();
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch CSV ${url}: HTTP ${res.status}`);
  return res.text();
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r') {
        if (text[i + 1] === '\n') i++;
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        if (row.length > 1 || row[0] !== '') rows.push(row);
        row = [];
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  return rows;
}

function parseBool(val) {
  return String(val).trim().toLowerCase() === 'true';
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

function getExpansionFromPatch(versionStr) {
  const num = parseFloat(versionStr);
  if (Number.isNaN(num)) return 2;
  const major = Math.floor(num);
  if (major <= 2) return 2;
  if (major >= 7) return 7;
  return major;
}

function getExpansionFromLevel(level) {
  if (level <= 50) return 2;
  if (level <= 60) return 3;
  if (level <= 70) return 4;
  if (level <= 80) return 5;
  if (level <= 90) return 6;
  return 7;
}

function normalizeIconUrl(iconPath) {
  if (!iconPath) return '';
  if (iconPath.startsWith('http')) return iconPath;
  if (iconPath.startsWith('/')) return `${ICON_ORIGIN}${iconPath}`;
  return `${ICON_ORIGIN}/${iconPath}`;
}

async function main() {
  console.log('Fetching FF14 Fisher & Spearfishing sources (Teamcraft + Official TC CSV)...');

  const [
    fishingLog,
    spearLog,
    fishingSources,
    spearSources,
    fishingSpotsJson,
    aetherytes,
    itemPatch,
    patchNames,
    itemsJson,
    itemIcons,
    twItems,
    twPlaces,
    fishParamCsv,
    spearItemCsv,
    subCatCsv,
    itemCsv,
    placeNameCsv,
    mapCsv,
    territoryCsv,
    aetheryteCsv,
    weatherCsv,
  ] = await Promise.all([
    fetchJson(`${TC_BASE}/fishing-log.json`),
    fetchJson(`${TC_BASE}/spear-fishing-log.json`),
    fetchJson(`${TC_BASE}/fishing-sources.json`),
    fetchJson(`${TC_BASE}/spearfishing-sources.json`),
    fetchJson(`${TC_BASE}/fishing-spots.json`),
    fetchJson(`${TC_BASE}/aetherytes.json`),
    fetchJson(`${TC_BASE}/item-patch.json`),
    fetchJson(`${TC_BASE}/patch-names.json`),
    fetchJson(`${TC_BASE}/items.json`),
    fetchJson(`${TC_BASE}/item-icons.json`),
    fetchJson(`${TC_BASE}/tw/tw-items.json`),
    fetchJson(`${TC_BASE}/tw/tw-places.json`),
    fetchText(`${DM_BASE}/FishParameter.csv`),
    fetchText(`${DM_BASE}/SpearfishingItem.csv`),
    fetchText(`${DM_BASE}/GatheringSubCategory.csv`),
    fetchText(`${DM_BASE}/Item.csv`),
    fetchText(`${DM_BASE}/PlaceName.csv`),
    fetchText(`${DM_BASE}/Map.csv`),
    fetchText(`${DM_BASE}/TerritoryType.csv`),
    fetchText(`${DM_BASE}/Aetheryte.csv`),
    fetchText(`${DM_BASE}/Weather.csv`),
  ]);

  // Patch cutoff (<= 7.35)
  const patch73Ids = Object.values(patchNames)
    .filter((p) => {
      const v = parseFloat(p.version);
      return !Number.isNaN(v) && v <= 7.35;
    })
    .map((p) => Number(p.id));
  const maxPatchId = Math.max(...patch73Ids);
  console.log(`Patch cutoff <= 7.35 => maxPatchId = ${maxPatchId} (${patchNames[maxPatchId]?.version})`);

  const isAllowedPatch = (itemId) => {
    const pid = itemPatch[itemId];
    return pid === undefined || pid === null || Number(pid) <= maxPatchId;
  };

  // Official TC Item names
  const itemRows = parseCsvRows(itemCsv);
  const itemHeader = itemRows[1] || [];
  const idxItemName = itemHeader.indexOf('Name');
  const officialItemNameById = new Map();
  for (let i = 3; i < itemRows.length; i++) {
    const r = itemRows[i];
    const id = Number(r[0]);
    const name = (r[idxItemName] || '').trim();
    if (id > 0 && name) officialItemNameById.set(id, name);
  }
  const getItemNameTw = (id) =>
    officialItemNameById.get(id) || (twItems[id]?.tw || '').trim() || (itemsJson[id]?.en || '').trim() || `#${id}`;

  // Official TC PlaceName, TerritoryType, Map, Aetheryte, Weather
  const placeRows = parseCsvRows(placeNameCsv);
  const placeHeader = placeRows[1] || [];
  const idxPlaceName = placeHeader.indexOf('Name') >= 0 ? placeHeader.indexOf('Name') : 1;
  const officialPlaceNameById = new Map();
  for (let i = 3; i < placeRows.length; i++) {
    const r = placeRows[i];
    const id = Number(r[0]);
    const name = (r[idxPlaceName] || '').trim();
    if (!Number.isNaN(id) && name) officialPlaceNameById.set(id, name);
  }

  const terrRows = parseCsvRows(territoryCsv);
  const idxTerrEx = (terrRows[1] || []).indexOf('ExVersion');
  const territoryExById = new Map();
  for (let i = 3; i < terrRows.length; i++) {
    const r = terrRows[i];
    const id = Number(r[0]);
    const ex = Number(r[idxTerrEx]);
    if (!Number.isNaN(id) && !Number.isNaN(ex)) territoryExById.set(id, ex);
  }

  const mapRows = parseCsvRows(mapCsv);
  const mapHeader = mapRows[1] || [];
  const idxMapPlace = mapHeader.indexOf('PlaceName');
  const idxMapTerr = mapHeader.indexOf('TerritoryType');
  const mapMetaById = new Map();
  for (let i = 3; i < mapRows.length; i++) {
    const r = mapRows[i];
    const mapId = Number(r[0]);
    const mapPlaceId = Number(r[idxMapPlace]);
    const terrId = Number(r[idxMapTerr]);
    if (mapId <= 0) continue;
    const mapNameTw = officialPlaceNameById.get(mapPlaceId) || twPlaces[mapPlaceId]?.tw || '';
    const exVal = territoryExById.has(terrId) ? territoryExById.get(terrId) : 0;
    mapMetaById.set(mapId, { mapPlaceId, mapNameTw, mapExpansion: exVal + 2 });
  }

  const aethRows = parseCsvRows(aetheryteCsv);
  const idxAethPlace = (aethRows[1] || []).indexOf('PlaceName');
  const officialAethNameById = new Map();
  for (let i = 3; i < aethRows.length; i++) {
    const r = aethRows[i];
    const id = Number(r[0]);
    const name = officialPlaceNameById.get(Number(r[idxAethPlace]));
    if (id > 0 && name) officialAethNameById.set(id, name);
  }

  const weatherRows = parseCsvRows(weatherCsv);
  const wHeader = weatherRows[1] || [];
  const idxWName = wHeader.indexOf('Name') >= 0 ? wHeader.indexOf('Name') : 2;
  const officialWeatherById = new Map();
  for (let i = 3; i < weatherRows.length; i++) {
    const r = weatherRows[i];
    const id = Number(r[0]);
    const name = (r[idxWName] || r[1] || '').trim();
    if (id > 0 && name) officialWeatherById.set(id, name);
  }

  // Nearest Aetheryte lookup
  const aethByMap = new Map();
  for (const a of aetherytes) {
    if (a.type !== 0 || !a.map) continue;
    if (!aethByMap.has(a.map)) aethByMap.set(a.map, []);
    aethByMap.get(a.map).push(a);
  }
  function findNearestAetheryte(mapId, x, y) {
    const list = aethByMap.get(mapId);
    if (!list || list.length === 0) return null;
    let best = null;
    let bestDist = Infinity;
    for (const a of list) {
      const dist = Math.hypot(x - a.x, y - a.y);
      if (dist < bestDist) {
        bestDist = dist;
        best = a;
      }
    }
    if (!best) return null;
    return officialAethNameById.get(best.id) || officialPlaceNameById.get(best.nameid) || twPlaces[best.nameid]?.tw || null;
  }

  // Fisher Folklore books from GatheringSubCategory.csv (ClassJob === 18)
  const subRows = parseCsvRows(subCatCsv);
  const subHeader = subRows[1] || [];
  const idxSubJob = subHeader.indexOf('ClassJob');
  const idxSubItem = subHeader.indexOf('Item');
  const idxSubName = subHeader.indexOf('FolkloreBook');
  const subCatById = new Map();
  const folkloreMetaById = new Map();
  for (let i = 3; i < subRows.length; i++) {
    const r = subRows[i];
    const key = Number(r[0]);
    const job = Number(r[idxSubJob]);
    const bookId = Number(r[idxSubItem]);
    const nameTw = (r[idxSubName] || '').trim();
    if (job === 18 && bookId > 0) {
      subCatById.set(key, { bookId, nameTw });
      if (!folkloreMetaById.has(bookId)) {
        folkloreMetaById.set(bookId, {
          id: bookId,
          nameTw: nameTw || getItemNameTw(bookId),
          job: 'FSH',
        });
      }
    }
  }

  // Index fishing-log.json for level & spot lookup
  const rodLevelByItem = new Map();
  const rodSpotsByItem = new Map();
  for (const entry of fishingLog) {
    const id = Number(entry.itemId);
    if (!rodLevelByItem.has(id) && entry.level) {
      rodLevelByItem.set(id, Number(entry.level));
    }
    if (entry.spot?.id) {
      if (!rodSpotsByItem.has(id)) rodSpotsByItem.set(id, []);
      rodSpotsByItem.get(id).push({
        id: Number(entry.spot.id),
        mapId: Number(entry.mapId) || 0,
        zoneId: Number(entry.zoneId) || 0,
        x: round1(Number(entry.spot.coords?.x) || 0),
        y: round1(Number(entry.spot.coords?.y) || 0),
        level: Number(entry.level) || 1,
        isOcean: false,
      });
    }
  }

  // Index fishing-spots.json by id
  const spotMetaById = new Map();
  for (const s of fishingSpotsJson) {
    const id = Number(s.id);
    const mapId = Number(s.mapId) || 0;
    const mapMeta = mapMetaById.get(mapId);
    const zoneNameTw = mapMeta?.mapNameTw || officialPlaceNameById.get(Number(s.placeId)) || twPlaces[s.placeId]?.tw || `Map #${mapId}`;
    const spotNameTw = officialPlaceNameById.get(Number(s.zoneId)) || twPlaces[s.zoneId]?.tw || `釣場 #${id}`;
    const x = round1(Number(s.coords?.x) || 0);
    const y = round1(Number(s.coords?.y) || 0);
    spotMetaById.set(id, {
      id,
      kind: 'rod',
      nameTw: spotNameTw,
      zoneNameTw,
      mapId,
      expansion: mapMeta?.mapExpansion ?? getExpansionFromLevel(Number(s.level) || 1),
      x,
      y,
      aetheryteTw: findNearestAetheryte(mapId, x, y),
      level: Number(s.level) || 1,
    });
  }

  // Index spear-fishing-log.json by itemId and spot id
  const spearSpotsByItem = new Map();
  const spearSpotMetaById = new Map();
  for (const entry of spearLog) {
    const itemId = Number(entry.itemId);
    const spotId = Number(entry.id) + 100000; // avoid id collision with rod fishing spots
    const mapId = Number(entry.mapId) || 0;
    const mapMeta = mapMetaById.get(mapId);
    const zoneNameTw = mapMeta?.mapNameTw || officialPlaceNameById.get(Number(entry.placeId)) || twPlaces[entry.placeId]?.tw || `Map #${mapId}`;
    const spotNameTw = officialPlaceNameById.get(Number(entry.zoneId)) || twPlaces[entry.zoneId]?.tw || `漁場 #${entry.id}`;
    const x = round1(Number(entry.coords?.x) || 0);
    const y = round1(Number(entry.coords?.y) || 0);
    if (!spearSpotMetaById.has(spotId)) {
      spearSpotMetaById.set(spotId, {
        id: spotId,
        kind: 'spear',
        nameTw: spotNameTw,
        zoneNameTw,
        mapId,
        expansion: mapMeta?.mapExpansion ?? 4,
        x,
        y,
        aetheryteTw: findNearestAetheryte(mapId, x, y),
        level: 61,
      });
    }
    if (!spearSpotsByItem.has(itemId)) spearSpotsByItem.set(itemId, []);
    if (!spearSpotsByItem.get(itemId).includes(spotId)) {
      spearSpotsByItem.get(itemId).push(spotId);
    }
  }

  // Parse FishParameter.csv (official countable rod fish: IsInLog = True)
  const fpRows = parseCsvRows(fishParamCsv);
  const fpH = fpRows[1] || [];
  const idxFpItem = fpH.indexOf('Item');
  const idxFpOcean = fpH.indexOf('OceanStars');
  const idxFpSpot = fpH.indexOf('FishingSpot');
  const idxFpSub = fpH.indexOf('GatheringSubCategory');
  const idxFpInLog = fpH.indexOf('IsInLog');
  const idxFpLvl = fpH.indexOf('GatheringItemLevel');

  // Helper lookup maps for compact output
  const usedWeathers = new Set();
  const usedBaitIds = new Set();
  const rodFishIdSet = new Set();

  const fishes = [];
  const spotFishMap = new Map(); // spotId -> Set(fishId)
  const spotRecordMap = new Map();

  let missingTw = 0;
  let missingSpotName = 0;
  let missingSource = 0;

  const ensureSpotRecord = (spotObj, isOcean = false) => {
    if (!spotRecordMap.has(spotObj.id)) {
      spotRecordMap.set(spotObj.id, {
        ...spotObj,
        kind: isOcean ? 'ocean' : spotObj.kind,
      });
    } else if (isOcean && spotRecordMap.get(spotObj.id).kind === 'rod') {
      spotRecordMap.get(spotObj.id).kind = 'ocean';
    }
    if (!spotFishMap.has(spotObj.id)) spotFishMap.set(spotObj.id, new Set());
  };

  // Pre-collect rod fish IDs so we can flag mooch baits accurately
  const rodEntries = [];
  const seenRodItems = new Set();
  for (let i = 3; i < fpRows.length; i++) {
    const r = fpRows[i];
    const itemId = Number(r[idxFpItem]);
    if (itemId <= 0 || !parseBool(r[idxFpInLog])) continue;
    if (!isAllowedPatch(itemId)) continue;
    if (seenRodItems.has(itemId)) continue;
    seenRodItems.add(itemId);
    rodFishIdSet.add(itemId);
    rodEntries.push({
      itemId,
      oceanStars: Number(r[idxFpOcean]) || 0,
      defaultSpotId: Number(r[idxFpSpot]) || 0,
      subCatId: Number(r[idxFpSub]) || 0,
      gItemLvl: Number(r[idxFpLvl]) || 0,
    });
  }

  // Compile rod fish
  for (const entry of rodEntries) {
    const { itemId, oceanStars, defaultSpotId, subCatId } = entry;
    const isOcean = oceanStars > 0;
    const subCat = subCatId > 0 ? subCatById.get(subCatId) : null;
    const folkloreBookId = subCat?.bookId ?? null;
    const folkloreBookNameTw = folkloreBookId ? (folkloreMetaById.get(folkloreBookId)?.nameTw || getItemNameTw(folkloreBookId)) : null;

    const rawSources = fishingSources[itemId] || [];
    if (rawSources.length === 0) missingSource++;

    // Deduplicate sources per spot (preferring the first entry with bait/spawn/weather info)
    const srcBySpot = new Map();
    for (const s of rawSources) {
      const spotId = Number(s.spot) || defaultSpotId;
      if (!spotId) continue;
      if (srcBySpot.has(spotId)) continue;
      const weathers = Array.isArray(s.weathers) && s.weathers.length > 0 ? s.weathers.map(Number) : undefined;
      const weathersFrom = Array.isArray(s.weathersFrom) && s.weathersFrom.length > 0 ? s.weathersFrom.map(Number) : undefined;
      if (weathers) weathers.forEach((w) => usedWeathers.add(w));
      if (weathersFrom) weathersFrom.forEach((w) => usedWeathers.add(w));

      const baitId = Number(s.bait) > 0 ? Number(s.bait) : undefined;
      if (baitId) usedBaitIds.add(baitId);

      const predators =
        Array.isArray(s.predators) && s.predators.length > 0
          ? s.predators.map((p) => {
              usedBaitIds.add(Number(p.id));
              return { id: Number(p.id), amount: Number(p.amount) || 1 };
            })
          : undefined;

      const info = { spotId };
      if (baitId) info.baitId = baitId;
      if (typeof s.tug === 'number' && s.tug >= 0) info.tug = s.tug;
      if (typeof s.hookset === 'number' && s.hookset > 0) info.hookset = s.hookset;
      if (typeof s.spawn === 'number' && s.duration !== undefined) {
        info.spawn = s.spawn;
        info.durationHours = Number(s.duration) || 2;
      }
      if (weathers) info.weathers = weathers;
      if (weathersFrom) info.weathersFrom = weathersFrom;
      if (s.snagging) info.snagging = true;
      if (predators) info.predators = predators;
      if (s.minGathering > 0) info.minGathering = Number(s.minGathering);
      srcBySpot.set(spotId, info);
    }

    // Fallback spot if fishingSources had none
    const spotIds = [];
    const fallbackSpotId = defaultSpotId || rodSpotsByItem.get(itemId)?.[0]?.id || 0;
    if (srcBySpot.size === 0 && fallbackSpotId > 0) {
      srcBySpot.set(fallbackSpotId, { spotId: fallbackSpotId });
    }

    for (const sid of srcBySpot.keys()) {
      const meta = spotMetaById.get(sid);
      if (meta) {
        ensureSpotRecord(meta, isOcean);
        spotFishMap.get(sid).add(itemId);
        spotIds.push(sid);
      } else {
        missingSpotName++;
      }
    }

    const sources = [...srcBySpot.values()].filter((s) => spotIds.includes(s.spotId)).slice(0, 6);
    const allSrc = [...srcBySpot.values()];

    const isTimed = allSrc.length > 0 && allSrc.some((s) => s.spawn !== undefined);
    const hasWeather = allSrc.length > 0 && allSrc.some((s) => (s.weathers?.length || 0) > 0 || (s.weathersFrom?.length || 0) > 0);
    const hasPredator = allSrc.length > 0 && allSrc.some((s) => (s.predators?.length || 0) > 0);
    const isFolklore = folkloreBookId !== null;

    let tier = 1;
    if (isFolklore) tier = 4;
    else if (isOcean) tier = 2;
    else if (isTimed || hasWeather || hasPredator) tier = 3;
    else tier = 1;

    const nameTw = officialItemNameById.get(itemId) || (twItems[itemId]?.tw || '').trim();
    if (!nameTw) missingTw++;

    const pid = itemPatch[itemId];
    const patchVersion = pid && patchNames[pid]?.version ? String(patchNames[pid].version) : '2.0';
    const firstSpot = spotRecordMap.get(spotIds[0]);
    const level = rodLevelByItem.get(itemId) || firstSpot?.level || 1;
    const expansion = getExpansionFromPatch(patchVersion) || getExpansionFromLevel(level);

    fishes.push({
      id: itemId,
      nameTw: nameTw || itemsJson[itemId]?.en || `#${itemId}`,
      nameEn: (itemsJson[itemId]?.en || '').trim(),
      nameJa: (itemsJson[itemId]?.ja || '').trim(),
      icon: normalizeIconUrl(itemIcons[itemId]),
      level,
      patch: patchVersion,
      expansion,
      kind: 'rod',
      isOcean,
      oceanStars,
      isTimed,
      hasWeather,
      hasPredator,
      isFolklore,
      folkloreBookId,
      folkloreBookNameTw,
      tier,
      spotIds,
      sources,
    });
  }

  // Parse SpearfishingItem.csv (IsVisible = True)
  const spRows = parseCsvRows(spearItemCsv);
  const spH = spRows[1] || [];
  const idxSpItem = spH.indexOf('Item');
  const idxSpVis = spH.indexOf('IsVisible');
  const seenSpear = new Set();

  for (let i = 3; i < spRows.length; i++) {
    const r = spRows[i];
    const itemId = Number(r[idxSpItem]);
    if (itemId <= 0 || !parseBool(r[idxSpVis])) continue;
    if (!isAllowedPatch(itemId)) continue;
    if (seenSpear.has(itemId) || seenRodItems.has(itemId)) continue;
    seenSpear.add(itemId);

    const rawSources = spearSources[itemId] || [];
    if (rawSources.length === 0) missingSource++;
    const s0 = rawSources[0] || {};

    const sSpotIds = spearSpotsByItem.get(itemId) || [];
    const validSpotIds = [];
    for (const sid of sSpotIds) {
      const meta = spearSpotMetaById.get(sid);
      if (meta) {
        ensureSpotRecord(meta, false);
        spotFishMap.get(sid).add(itemId);
        validSpotIds.push(sid);
      }
    }

    const predators =
      Array.isArray(s0.predators) && s0.predators.length > 0
        ? s0.predators.map((p) => {
            usedBaitIds.add(Number(p.id));
            return { id: Number(p.id), amount: Number(p.amount) || 1 };
          })
        : undefined;

    const srcInfo = { spotId: validSpotIds[0] || 0 };
    if (typeof s0.shadowSize === 'number') srcInfo.shadowSize = s0.shadowSize;
    if (typeof s0.speed === 'number') srcInfo.speed = s0.speed;
    if (typeof s0.spawn === 'number' && s0.duration !== undefined) {
      srcInfo.spawn = s0.spawn;
      srcInfo.durationHours = Number(s0.duration) || 2;
    }
    if (predators) srcInfo.predators = predators;

    const isTimed = srcInfo.spawn !== undefined;
    const hasPredator = Boolean(predators && predators.length > 0);
    const nameTw = officialItemNameById.get(itemId) || (twItems[itemId]?.tw || '').trim();
    if (!nameTw) missingTw++;

    const pid = itemPatch[itemId];
    const patchVersion = pid && patchNames[pid]?.version ? String(patchNames[pid].version) : '4.0';
    const expansion = getExpansionFromPatch(patchVersion) || 4;
    const level = expansion === 4 ? 65 : expansion === 5 ? 75 : expansion === 6 ? 85 : 95;

    // Update spearfishing spot level approx from its fish
    for (const sid of validSpotIds) {
      const sp = spotRecordMap.get(sid);
      if (sp) sp.level = level;
    }

    fishes.push({
      id: itemId,
      nameTw: nameTw || itemsJson[itemId]?.en || `#${itemId}`,
      nameEn: (itemsJson[itemId]?.en || '').trim(),
      nameJa: (itemsJson[itemId]?.ja || '').trim(),
      icon: normalizeIconUrl(itemIcons[itemId]),
      level,
      patch: patchVersion,
      expansion,
      kind: 'spear',
      isOcean: false,
      oceanStars: 0,
      isTimed,
      hasWeather: false,
      hasPredator,
      isFolklore: false,
      folkloreBookId: null,
      folkloreBookNameTw: null,
      tier: 2,
      spotIds: validSpotIds,
      sources: validSpotIds.length > 0 ? [srcInfo] : [],
    });
  }

  // Finalize compact lookup dicts
  const weathers = {};
  for (const wid of [...usedWeathers].sort((a, b) => a - b)) {
    const nm = officialWeatherById.get(wid);
    if (nm) weathers[wid] = nm;
  }

  const baits = {};
  for (const bid of [...usedBaitIds].sort((a, b) => a - b)) {
    baits[bid] = {
      nameTw: getItemNameTw(bid),
      isFish: rodFishIdSet.has(bid) || seenSpear.has(bid),
    };
  }

  // Finalize spots sorted by expansion -> map -> level -> name
  // Ensure each spot's expansion reflects its contained fish when territory ExVersion lags (e.g., Ocean Fishing / Shirogane / 6.0 spearfishing)
  const fishByIdForSpot = new Map(fishes.map((f) => [f.id, f]));
  const spots = [...spotRecordMap.values()]
    .map((sp) => {
      const fishIds = [...(spotFishMap.get(sp.id) || [])];
      const fishExps = fishIds.map((id) => fishByIdForSpot.get(id)?.expansion).filter(Boolean);
      const expansion = fishExps.length > 0 && !fishExps.includes(sp.expansion) ? Math.min(...fishExps) : sp.expansion;
      return {
        ...sp,
        expansion,
        fishIds,
      };
    })
    .filter((sp) => sp.fishIds.length > 0)
    .sort((a, b) => {
      if (a.expansion !== b.expansion) return a.expansion - b.expansion;
      if (a.kind !== b.kind) {
        const order = { rod: 0, spear: 1, ocean: 2 };
        return order[a.kind] - order[b.kind];
      }
      if (a.zoneNameTw !== b.zoneNameTw) return a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant');
      return a.level - b.level;
    });

  // Finalize Fisher Folklore books
  const bookItemsMap = new Map();
  for (const f of fishes) {
    if (!f.folkloreBookId) continue;
    if (!bookItemsMap.has(f.folkloreBookId)) bookItemsMap.set(f.folkloreBookId, []);
    bookItemsMap.get(f.folkloreBookId).push(f.id);
  }
  const folkloreBooks = [...bookItemsMap.entries()]
    .map(([bookId, itemIds]) => {
      const sample = itemIds.map((id) => fishes.find((f) => f.id === id)).filter(Boolean);
      const expansion = sample.length > 0 ? Math.min(...sample.map((f) => f.expansion)) : 3;
      return {
        id: bookId,
        nameTw: folkloreMetaById.get(bookId)?.nameTw || getItemNameTw(bookId),
        job: 'FSH',
        expansion,
        itemIds,
      };
    })
    .sort((a, b) => a.expansion - b.expansion || a.id - b.id);

  // Sort fishes by expansion -> level -> id
  fishes.sort((a, b) => a.expansion - b.expansion || a.level - b.level || a.id - b.id);

  const rodCount = fishes.filter((f) => f.kind === 'rod').length;
  const spearCount = fishes.filter((f) => f.kind === 'spear').length;
  const oceanCount = fishes.filter((f) => f.isOcean).length;

  const output = {
    meta: {
      patchRange: '2.0–7.3',
      maxPatchVersion: patchNames[maxPatchId]?.version || '7.35',
      generatedAt: new Date().toISOString(),
      targets: {
        vii: 1140,
        viii: 1460,
        labelVII: '專研釣魚筆記7',
        labelVIII: '專研釣魚筆記8',
        rewardVII: '輝煌漁劫釣竿',
      },
      counts: {
        total: fishes.length,
        rod: rodCount,
        spear: spearCount,
        ocean: oceanCount,
        spots: spots.length,
        folkloreBooks: folkloreBooks.length,
      },
    },
    weathers,
    baits,
    spots,
    folkloreBooks,
    fishes,
  };

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  const jsonStr = JSON.stringify(output);
  await writeFile(OUT_FILE, jsonStr, 'utf8');

  const sizeKb = (Buffer.byteLength(jsonStr, 'utf8') / 1024).toFixed(1);
  console.log('\n=== Fishing Data Build Summary ===');
  console.log(`Output file     : ${OUT_FILE} (${sizeKb} KB)`);
  console.log(`Total countable : ${fishes.length} (target VII: 1140, VIII: 1460)`);
  console.log(`Rod / Spear     : ${rodCount} rod / ${spearCount} spear (ocean: ${oceanCount})`);
  console.log(`Fishing spots   : ${spots.length}`);
  console.log(`Folklore books  : ${folkloreBooks.length}`);
  console.log(`Weathers / Baits: ${Object.keys(weathers).length} / ${Object.keys(baits).length}`);
  console.log(`Missing TW name : ${missingTw}`);
  console.log(`Missing spot    : ${missingSpotName}`);
  console.log(`Missing source  : ${missingSource}`);
  console.log(`Tiers           : ${[1, 2, 3, 4].map((t) => `T${t}=${fishes.filter((f) => f.tier === t).length}`).join(', ')}`);

  console.log('\n=== Sample Fish Check ===');
  for (const name of ['羅敏薩鯷魚', '驚喜蛋', '長吻帆蜥魚', '紫鱗魚']) {
    const f = fishes.find((x) => x.nameTw === name);
    if (!f) continue;
    const sp = spotRecordMap.get(f.spotIds[0]);
    const s = f.sources[0];
    console.log(
      `  ${f.nameTw} (${f.kind}, T${f.tier}, ${f.patch}): ${sp?.zoneNameTw}・${sp?.nameTw} (${sp?.x}, ${sp?.y}) bait=${s?.baitId ? baits[s.baitId]?.nameTw : '-'} tug=${s?.tug ?? '-'} spawn=${s?.spawn ?? '-'}`
    );
  }
  const f73 = fishes.filter((x) => x.patch.startsWith('7.3')).slice(0, 5);
  console.log(`Patch 7.3 fish  : ${f73.map((x) => x.nameTw).join(', ')} (total ${fishes.filter((x) => x.patch.startsWith('7.3')).length})`);
}

main().catch((err) => {
  console.error('Fishing build failed:', err);
  process.exit(1);
});
