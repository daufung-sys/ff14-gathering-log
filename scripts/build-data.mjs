import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_FILE = path.resolve(__dirname, '../src/data/gathering-data.json');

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

/**
 * RFC 4180 compliant CSV parser handling quoted fields and escaped double quotes.
 * Note: datamining-tc CSVs may contain embedded newlines inside quoted descriptions,
 * so we parse the full text as a state machine rather than splitting on '\n' first.
 */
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

function parseBool(val) {
  return String(val).trim().toLowerCase() === 'true';
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

async function main() {
  console.log('Fetching FF14 Teamcraft & Traditional Chinese datamining sources...');

  const [
    logPages,
    gatheringItems,
    nodes,
    aetherytes,
    itemPatch,
    patchNames,
    twItems,
    items,
    twPlaces,
    places,
    itemIcons,
    subCatCsv,
    itemCsv,
    placeNameCsv,
    mapCsv,
    territoryCsv,
    aetheryteCsv,
    gatheringItemCsv,
  ] = await Promise.all([
    fetchJson(`${TC_BASE}/gathering-log-pages.json`),
    fetchJson(`${TC_BASE}/gathering-items.json`),
    fetchJson(`${TC_BASE}/nodes.json`),
    fetchJson(`${TC_BASE}/aetherytes.json`),
    fetchJson(`${TC_BASE}/item-patch.json`),
    fetchJson(`${TC_BASE}/patch-names.json`),
    fetchJson(`${TC_BASE}/tw/tw-items.json`),
    fetchJson(`${TC_BASE}/items.json`),
    fetchJson(`${TC_BASE}/tw/tw-places.json`),
    fetchJson(`${TC_BASE}/places.json`),
    fetchJson(`${TC_BASE}/item-icons.json`),
    fetchText(`${DM_BASE}/GatheringSubCategory.csv`),
    fetchText(`${DM_BASE}/Item.csv`),
    fetchText(`${DM_BASE}/PlaceName.csv`),
    fetchText(`${DM_BASE}/Map.csv`),
    fetchText(`${DM_BASE}/TerritoryType.csv`),
    fetchText(`${DM_BASE}/Aetheryte.csv`),
    fetchText(`${DM_BASE}/GatheringItem.csv`),
  ]);

  // 1. Determine patch cutoff (<= 7.35)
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

  // 2. Parse GatheringSubCategory.csv (folklore books mapped by page.id)
  const subCatRows = parseCsvRows(subCatCsv);
  const subCatHeader = subCatRows[1] || [];
  const subCatItemIdx = subCatHeader.indexOf('Item');
  const subCatBookIdx = subCatHeader.indexOf('FolkloreBook');
  const subCatClassJobIdx = subCatHeader.indexOf('ClassJob');
  const subCatGTypeIdx = subCatHeader.indexOf('GatheringType');
  if (subCatItemIdx < 0 || subCatBookIdx < 0) {
    throw new Error(`Unexpected GatheringSubCategory.csv headers: ${subCatHeader.join(', ')}`);
  }

  const subCatByPageId = new Map();
  const folkloreBookMetaById = new Map();

  for (let i = 3; i < subCatRows.length; i++) {
    const r = subCatRows[i];
    const key = Number(r[0]);
    const bookId = Number(r[subCatItemIdx]);
    const bookName = (r[subCatBookIdx] || '').trim();
    const classJob = subCatClassJobIdx >= 0 ? Number(r[subCatClassJobIdx]) : 0;
    const gType = subCatGTypeIdx >= 0 ? Number(r[subCatGTypeIdx]) : -1;
    const job = classJob === 16 || gType === 0 || gType === 1 ? 'MIN' : classJob === 17 || gType === 2 || gType === 3 ? 'BTN' : 'MIN';
    if (!Number.isNaN(key) && bookId > 0) {
      subCatByPageId.set(key, { bookId, bookName, job });
      if (!folkloreBookMetaById.has(bookId)) {
        folkloreBookMetaById.set(bookId, {
          id: bookId,
          nameTw: bookName || twItems[bookId]?.tw || items[bookId]?.en || `傳承錄 #${bookId}`,
          job,
        });
      }
    }
  }

  // 3. Parse Item.csv dynamically locating Name, IsCollectable, AlwaysCollectable, AetherialReduce
  const itemRows = parseCsvRows(itemCsv);
  const itemHeader = itemRows[1] || [];
  const idxItemName = itemHeader.indexOf('Name');
  const idxIsCollectable = itemHeader.indexOf('IsCollectable');
  const idxAlwaysCollectable = itemHeader.indexOf('AlwaysCollectable');
  const idxAetherialReduce = itemHeader.indexOf('AetherialReduce');
  if (idxIsCollectable < 0 || idxAlwaysCollectable < 0 || idxAetherialReduce < 0) {
    throw new Error(
      `Missing expected Item.csv columns: IsCollectable=${idxIsCollectable}, AlwaysCollectable=${idxAlwaysCollectable}, AetherialReduce=${idxAetherialReduce}`
    );
  }
  console.log(
    `Item.csv columns verified: Name=${idxItemName}, IsCollectable=${idxIsCollectable}, AlwaysCollectable=${idxAlwaysCollectable}, AetherialReduce=${idxAetherialReduce}`
  );

  const officialItemNameById = new Map();
  const itemFlags = new Map();
  for (let i = 3; i < itemRows.length; i++) {
    const r = itemRows[i];
    const id = Number(r[0]);
    if (!Number.isFinite(id) || id <= 0) continue;
    if (idxItemName >= 0) {
      const nm = (r[idxItemName] || '').trim();
      if (nm) officialItemNameById.set(id, nm);
    }
    const isCollectable = parseBool(r[idxIsCollectable]);
    const alwaysCollectable = parseBool(r[idxAlwaysCollectable]);
    const aetherialReduce = Number(r[idxAetherialReduce]) || 0;
    if (isCollectable || alwaysCollectable || aetherialReduce > 0) {
      itemFlags.set(id, { isCollectable, alwaysCollectable, aetherialReduce });
    }
  }

  // 3b. Parse official TC PlaceName.csv, TerritoryType.csv, Map.csv, and Aetheryte.csv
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

  const territoryRows = parseCsvRows(territoryCsv);
  const territoryHeader = territoryRows[1] || [];
  const idxTerritoryEx = territoryHeader.indexOf('ExVersion');
  if (idxTerritoryEx < 0) {
    throw new Error(`Unexpected TerritoryType.csv headers: ${territoryHeader.join(', ')}`);
  }
  const territoryExById = new Map();
  for (let i = 3; i < territoryRows.length; i++) {
    const r = territoryRows[i];
    const id = Number(r[0]);
    const ex = Number(r[idxTerritoryEx]);
    if (!Number.isNaN(id) && !Number.isNaN(ex)) territoryExById.set(id, ex);
  }

  const mapRows = parseCsvRows(mapCsv);
  const mapHeader = mapRows[1] || [];
  const idxMapPlace = mapHeader.indexOf('PlaceName');
  const idxMapTerritory = mapHeader.indexOf('TerritoryType');
  if (idxMapPlace < 0 || idxMapTerritory < 0) {
    throw new Error(`Unexpected Map.csv headers: ${mapHeader.join(', ')}`);
  }
  const mapMetaById = new Map();
  for (let i = 3; i < mapRows.length; i++) {
    const r = mapRows[i];
    const mapId = Number(r[0]);
    const mapPlaceId = Number(r[idxMapPlace]);
    const territoryId = Number(r[idxMapTerritory]);
    if (Number.isNaN(mapId) || mapId <= 0) continue;
    const mapNameTw = officialPlaceNameById.get(mapPlaceId) || twPlaces[mapPlaceId]?.tw || '';
    const exVal = territoryExById.has(territoryId) ? territoryExById.get(territoryId) : 0;
    mapMetaById.set(mapId, {
      mapPlaceId,
      mapNameTw,
      mapExpansion: exVal + 2,
    });
  }

  const aethRows = parseCsvRows(aetheryteCsv);
  const aethHeader = aethRows[1] || [];
  const idxAethPlace = aethHeader.indexOf('PlaceName');
  if (idxAethPlace < 0) {
    throw new Error(`Unexpected Aetheryte.csv headers: ${aethHeader.join(', ')}`);
  }
  const officialAetheryteNameById = new Map();
  for (let i = 3; i < aethRows.length; i++) {
    const r = aethRows[i];
    const id = Number(r[0]);
    const placeId = Number(r[idxAethPlace]);
    const name = officialPlaceNameById.get(placeId);
    if (!Number.isNaN(id) && name) officialAetheryteNameById.set(id, name);
  }
  console.log(
    `Official TC tables loaded: places=${officialPlaceNameById.size}, maps=${mapMetaById.size}, territories=${territoryExById.size}, aetherytes=${officialAetheryteNameById.size}`
  );

  // 3c. Parse GatheringItem.csv to get the official client markable/achievement-counting flag
  // col 3 = shown in log, col 4 = markable in log / counts toward achievement (includes 無屬性水晶 & 黑暗物質晶簇)
  const gItemRows = parseCsvRows(gatheringItemCsv);
  const canMarkInLogByItemId = new Set();
  for (let i = 3; i < gItemRows.length; i++) {
    const r = gItemRows[i];
    const itemId = Number(r[1]);
    if (itemId > 0 && parseBool(r[3]) && parseBool(r[4])) {
      canMarkInLogByItemId.add(itemId);
    }
  }
  if (canMarkInLogByItemId.size < 700) {
    throw new Error(
      `Unexpected GatheringItem.csv markable count (${canMarkInLogByItemId.size} < 700); check column layout.`
    );
  }
  console.log(`GatheringItem.csv markable/achievement items loaded: ${canMarkInLogByItemId.size}`);

  // 4. Build job sets from gathering-log-pages.json (after patch cutoff)
  const SUBTYPE_META = {
    0: { job: 'MIN', label: '採掘' },
    1: { job: 'MIN', label: '碎石' },
    2: { job: 'BTN', label: '採伐' },
    3: { job: 'BTN', label: '割草' },
  };

  const minSet = new Set();
  const btnSet = new Set();
  const itemLogMeta = new Map(); // itemId -> { level, stars, hiddenFlag, subTypes: Set, folkloreBookIds: Set }

  for (const subTypeKey of ['0', '1', '2', '3']) {
    const subType = Number(subTypeKey);
    const job = SUBTYPE_META[subType].job;
    for (const page of logPages[subTypeKey] || []) {
      const subCat = page.id >= 2000 ? subCatByPageId.get(page.id) : null;
      for (const entry of page.items || []) {
        const id = Number(entry.itemId);
        if (!isAllowedPatch(id)) continue;
        if (job === 'MIN') minSet.add(id);
        else btnSet.add(id);

        if (!itemLogMeta.has(id)) {
          itemLogMeta.set(id, {
            level: Number(entry.lvl) || Number(page.startLevel) || 1,
            stars: Number(entry.stars) || 0,
            hiddenFlag: Number(entry.hidden) === 1,
            subTypes: new Set([subType]),
            folkloreBookIds: new Set(),
          });
        } else {
          const meta = itemLogMeta.get(id);
          meta.subTypes.add(subType);
          if (Number(entry.hidden) === 1) meta.hiddenFlag = true;
          if ((Number(entry.stars) || 0) > meta.stars) meta.stars = Number(entry.stars) || 0;
          if ((Number(entry.lvl) || 0) > meta.level) meta.level = Number(entry.lvl) || meta.level;
        }
        if (subCat?.bookId) {
          itemLogMeta.get(id).folkloreBookIds.add(subCat.bookId);
        }
      }
    }
  }

  // 5. Index main Aetherytes by map
  const aetherytesByMap = new Map();
  for (const a of aetherytes) {
    if (a.type !== 0 || !a.map) continue;
    if (!aetherytesByMap.has(a.map)) aetherytesByMap.set(a.map, []);
    aetherytesByMap.get(a.map).push(a);
  }

  function findNearestAetheryte(mapId, x, y) {
    const list = aetherytesByMap.get(mapId);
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
    return (
      officialAetheryteNameById.get(best.id) ||
      officialPlaceNameById.get(best.nameid) ||
      twPlaces[best.nameid]?.tw ||
      places[best.nameid]?.en ||
      null
    );
  }

  // 6. Reverse map Sublime variants (baseItem -> sublimeVariant)
  const sublimeParentById = new Map();
  for (const g of Object.values(gatheringItems)) {
    if (g?.sublimeVariant && g.itemId) {
      sublimeParentById.set(Number(g.sublimeVariant), Number(g.itemId));
    }
  }

  // 7. Index nodes.json by itemId
  const rawNodesByItem = new Map();
  const pushRawNode = (itemId, nodeObj) => {
    if (!rawNodesByItem.has(itemId)) rawNodesByItem.set(itemId, []);
    rawNodesByItem.get(itemId).push(nodeObj);
  };

  let skippedPhantomNodes = 0;
  for (const [nid, n] of Object.entries(nodes)) {
    const mapId = Number(n.map) || 0;
    if (mapId <= 0) {
      skippedPhantomNodes++;
      continue;
    }
    const nodeItems = Array.isArray(n.items) ? n.items : [];
    const nodeHidden = Array.isArray(n.hiddenItems) ? n.hiddenItems : [];
    const baseInfo = {
      nodeId: nid,
      type: Number(n.type),
      level: Number(n.level) || 1,
      mapId,
      zoneId: Number(n.zoneid) || 0,
      x: round1(Number(n.x) || 0),
      y: round1(Number(n.y) || 0),
      spawns: Array.isArray(n.spawns) ? [...n.spawns].map(Number).sort((a, b) => a - b) : [],
      duration: Number(n.duration) || 0,
      limited: Boolean(n.limited),
      legendary: Boolean(n.legendary),
      ephemeral: Boolean(n.ephemeral),
      folklore: n.folklore ? Number(n.folklore) : null,
    };

    nodeItems.forEach((id, idx) => {
      pushRawNode(Number(id), {
        ...baseInfo,
        isHiddenOnNode: false,
        slot: nodeItems.length > 1 ? idx + 1 : null,
      });
    });

    for (const id of nodeHidden) {
      pushRawNode(Number(id), {
        ...baseInfo,
        isHiddenOnNode: true,
        slot: null,
      });
    }
  }

  // 8. Build rich item records
  const allItemIds = [...itemLogMeta.keys()].sort((a, b) => a - b);
  const compiledItems = [];

  let missingTw = 0;
  let missingPlace = 0;
  let missingNodes = 0;

  for (const id of allItemIds) {
    const meta = itemLogMeta.get(id);
    const inMin = minSet.has(id);
    const inBtn = btnSet.has(id);
    const isShared = inMin && inBtn;
    const jobs = isShared ? ['MIN', 'BTN'] : inMin ? ['MIN'] : ['BTN'];
    const countsForAchievement = canMarkInLogByItemId.has(id);

    const pid = itemPatch[id];
    const patchVersion = pid && patchNames[pid]?.version ? String(patchNames[pid].version) : '2.0';
    const expansion = getExpansionFromPatch(patchVersion) || getExpansionFromLevel(meta.level);

    const nameTw = (officialItemNameById.get(id) || twItems[id]?.tw || '').trim();
    if (!nameTw) missingTw++;
    const nameEn = (items[id]?.en || '').trim();
    const nameJa = (items[id]?.ja || '').trim();
    const icon = normalizeIconUrl(itemIcons[id]);

    // Check sublime parent fallback
    const sublimeParentId = sublimeParentById.get(id) || null;
    const isSublime = sublimeParentId !== null;
    const sublimeBaseNameTw = isSublime ? (twItems[sublimeParentId]?.tw || items[sublimeParentId]?.en || null) : null;

    let candidates = rawNodesByItem.get(id) || [];
    if (candidates.length === 0 && sublimeParentId) {
      candidates = rawNodesByItem.get(sublimeParentId) || [];
    }

    // Filter to nodes matching the item's gathering job(s)
    const allowedTypes = new Set();
    if (inMin) {
      allowedTypes.add(0);
      allowedTypes.add(1);
    }
    if (inBtn) {
      allowedTypes.add(2);
      allowedTypes.add(3);
    }
    const jobMatched = candidates.filter((n) => allowedTypes.has(n.type));
    const chosenRaw = jobMatched.length > 0 ? jobMatched : candidates;

    // Deduplicate identical nodes (same map, rounded coords, spawns, duration, type, folklore)
    const dedupMap = new Map();
    for (const n of chosenRaw) {
      const mapMeta = mapMetaById.get(n.mapId);
      const rawSub = (officialPlaceNameById.get(n.zoneId) || twPlaces[n.zoneId]?.tw || '').trim();
      const mapNameTw = (mapMeta?.mapNameTw || '').trim();
      const zoneNameTw = mapNameTw || rawSub || places[n.zoneId]?.en || `Map #${n.mapId}`;
      if (!mapNameTw && !rawSub) missingPlace++;
      const subAreaNameTw = rawSub && rawSub !== zoneNameTw ? rawSub : null;
      const zoneId = mapMeta?.mapPlaceId || n.zoneId;
      const mapExpansion = mapMeta?.mapExpansion ?? 2;
      const aetheryteTw = findNearestAetheryte(n.mapId, n.x, n.y);
      const dedupKey = `${n.type}|${n.mapId}|${n.x}|${n.y}|${n.spawns.join(',')}|${n.duration}|${n.folklore || 0}|${n.isHiddenOnNode ? 1 : 0}`;
      if (!dedupMap.has(dedupKey)) {
        const folkloreName = n.folklore
          ? folkloreBookMetaById.get(n.folklore)?.nameTw || officialItemNameById.get(n.folklore) || twItems[n.folklore]?.tw || null
          : null;
        dedupMap.set(dedupKey, {
          nodeId: n.nodeId,
          type: n.type,
          zoneId,
          zoneNameTw,
          subAreaNameTw,
          mapId: n.mapId,
          mapExpansion,
          x: n.x,
          y: n.y,
          aetheryteTw,
          spawns: n.spawns,
          duration: n.duration,
          limited: n.limited || n.spawns.length > 0,
          legendary: n.legendary,
          ephemeral: n.ephemeral,
          folkloreBookId: n.folklore,
          folkloreBookNameTw: folkloreName,
          isHiddenOnNode: n.isHiddenOnNode,
          slot: n.slot,
        });
      }
    }

    const nodeList = [...dedupMap.values()].sort((a, b) => {
      // Prefer non-hidden, non-limited, then lower spawn hour
      if (a.limited !== b.limited) return a.limited ? 1 : -1;
      if (a.isHiddenOnNode !== b.isHiddenOnNode) return a.isHiddenOnNode ? 1 : -1;
      return a.zoneNameTw.localeCompare(b.zoneNameTw, 'zh-Hant');
    });

    if (nodeList.length === 0) {
      missingNodes++;
      console.warn(`  [WARN] Item ${id} (${nameTw}) has 0 nodes!`);
    }

    // Derive aggregate flags
    const hasNormalNode = nodeList.some((n) => !n.limited && !n.spawns.length && !n.ephemeral);
    const isTimed = nodeList.length > 0 && !hasNormalNode && nodeList.every((n) => n.limited || n.spawns.length > 0);
    const isEphemeral = nodeList.length > 0 && nodeList.every((n) => n.ephemeral);
    const isHidden =
      meta.hiddenFlag ||
      (nodeList.length > 0 && nodeList.every((n) => n.isHiddenOnNode));

    // Folklore requirement: check page-level folklore book first, then node-level folklore requirement
    let folkloreBookId = null;
    if (meta.folkloreBookIds.size > 0) {
      folkloreBookId = [...meta.folkloreBookIds][0];
    } else if (nodeList.length > 0 && nodeList.every((n) => n.folkloreBookId)) {
      folkloreBookId = nodeList[0].folkloreBookId;
    }
    const isFolklore = folkloreBookId !== null;
    const folkloreBookNameTw = isFolklore
      ? folkloreBookMetaById.get(folkloreBookId)?.nameTw || twItems[folkloreBookId]?.tw || null
      : null;

    const flags = itemFlags.get(id);
    const isCollectable = Boolean(flags?.isCollectable || flags?.alwaysCollectable);
    const isAetherialReduce = Boolean(flags?.aetherialReduce && flags.aetherialReduce > 0);
    const noInGameCheckmark = isCollectable || isAetherialReduce || isEphemeral;

    // Tier classification for Fast Path:
    // 1 = Normal (anytime, not hidden)
    // 2 = Hidden (anytime, hidden on node)
    // 3 = Timed without folklore (wait ET only)
    // 4 = Folklore timed
    let tier = 1;
    if (isFolklore) tier = 4;
    else if (isTimed || isEphemeral) tier = 3;
    else if (isHidden) tier = 2;

    compiledItems.push({
      id,
      nameTw: nameTw || nameEn || `#${id}`,
      nameEn,
      nameJa,
      icon,
      level: meta.level,
      stars: meta.stars,
      patch: patchVersion,
      expansion,
      jobs,
      isShared,
      countsForAchievement,
      isHidden,
      isTimed,
      isEphemeral,
      isFolklore,
      folkloreBookId,
      folkloreBookNameTw,
      isSublime,
      sublimeBaseNameTw,
      isCollectable,
      noInGameCheckmark,
      tier,
      nodes: nodeList,
    });
  }

  const itemById = new Map(compiledItems.map((it) => [it.id, it]));

  // 9. Compile Notebook Pages preserving exact in-game order
  const compiledPages = [];
  for (const subTypeKey of ['0', '1', '2', '3']) {
    const subType = Number(subTypeKey);
    const { job, label: subTypeLabel } = SUBTYPE_META[subType];
    for (const page of logPages[subTypeKey] || []) {
      const pageItemIds = (page.items || [])
        .map((e) => Number(e.itemId))
        .filter((id) => itemById.has(id));
      if (pageItemIds.length === 0) continue;

      const isFolklorePage = page.id >= 2000;
      const subCat = isFolklorePage ? subCatByPageId.get(page.id) : null;
      const rawStartLevel = Number(page.startLevel) || 1;
      const bracketStart = Math.floor((rawStartLevel - 1) / 5) * 5 + 1;
      const startLevel = isFolklorePage ? rawStartLevel : bracketStart;
      const label = isFolklorePage
        ? subCat?.bookName || folkloreBookMetaById.get(subCat?.bookId)?.nameTw || `傳承錄 Lv.${startLevel}`
        : `Lv.${bracketStart}–${bracketStart + 4}`;

      compiledPages.push({
        id: Number(page.id),
        subType,
        subTypeLabel,
        job,
        startLevel,
        isFolklorePage,
        folkloreBookId: subCat?.bookId || null,
        label,
        itemIds: pageItemIds,
      });
    }
  }

  // 10. Compile deduplicated Folklore Books referenced by 2.0–7.3 items
  const bookItemsMap = new Map();
  for (const it of compiledItems) {
    if (!it.folkloreBookId) continue;
    if (!bookItemsMap.has(it.folkloreBookId)) bookItemsMap.set(it.folkloreBookId, []);
    if (it.countsForAchievement) {
      bookItemsMap.get(it.folkloreBookId).push(it.id);
    }
  }

  const compiledFolkloreBooks = [];
  for (const [bookId, itemIds] of bookItemsMap.entries()) {
    const meta = folkloreBookMetaById.get(bookId);
    const sampleItems = itemIds.map((id) => itemById.get(id)).filter(Boolean);
    const maxExp = sampleItems.length > 0 ? Math.max(...sampleItems.map((i) => i.expansion)) : 3;
    const minExp = sampleItems.length > 0 ? Math.min(...sampleItems.map((i) => i.expansion)) : maxExp;
    const job =
      meta?.job ||
      (sampleItems.some((i) => i.jobs.includes('MIN')) ? 'MIN' : 'BTN');
    compiledFolkloreBooks.push({
      id: bookId,
      nameTw: meta?.nameTw || twItems[bookId]?.tw || `傳承錄 #${bookId}`,
      job,
      expansion: minExp,
      itemIds,
    });
  }

  compiledFolkloreBooks.sort((a, b) => {
    if (a.job !== b.job) return a.job === 'MIN' ? -1 : 1;
    if (a.expansion !== b.expansion) return a.expansion - b.expansion;
    return a.id - b.id;
  });

  // 11. Output minified JSON
  const minExcl = compiledItems.filter((i) => i.countsForAchievement && i.jobs.includes('MIN'));
  const btnExcl = compiledItems.filter((i) => i.countsForAchievement && i.jobs.includes('BTN'));
  const excludedItems = compiledItems.filter((i) => !i.countsForAchievement);

  const output = {
    meta: {
      patchRange: '2.0–7.3',
      maxPatchVersion: patchNames[maxPatchId]?.version || '7.35',
      generatedAt: new Date().toISOString(),
      targets: {
        MIN: { vii: 220, viii: 260, labelVII: '專研採掘筆記7', labelVIII: '專研採掘筆記8', rewardVII: '輝煌鬼礦鶴嘴鋤' },
        BTN: { vii: 340, viii: 380, labelVII: '專研採伐筆記7', labelVIII: '專研採伐筆記8', rewardVII: '輝煌獷野手斧' },
      },
      counts: {
        totalItems: compiledItems.length,
        minExclusive: minExcl.length,
        btnExclusive: btnExcl.length,
        shared: excludedItems.length,
        folkloreBooks: compiledFolkloreBooks.length,
        pages: compiledPages.length,
      },
    },
    items: compiledItems,
    pages: compiledPages,
    folkloreBooks: compiledFolkloreBooks,
  };

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(output), 'utf8');

  const sizeKb = (Buffer.byteLength(JSON.stringify(output), 'utf8') / 1024).toFixed(1);
  console.log('\n=== Gathering Data Build Summary ===');
  console.log(`Output file     : ${OUT_FILE} (${sizeKb} KB)`);
  console.log(`Total items     : ${compiledItems.length}`);
  console.log(`MIN countable   : ${minExcl.length} (target VII: 220, VIII: 260)`);
  console.log(`BTN countable   : ${btnExcl.length} (target VII: 340, VIII: 380)`);
  console.log(`Excluded items  : ${excludedItems.length}`);
  console.log(`Notebook pages  : ${compiledPages.length}`);
  console.log(`Folklore books  : ${compiledFolkloreBooks.length}`);
  const uniqueMapIds = new Set();
  let zeroMapNodes = 0;
  for (const it of compiledItems) {
    for (const n of it.nodes) {
      if (n.mapId <= 0) zeroMapNodes++;
      else uniqueMapIds.add(n.mapId);
    }
  }

  console.log(`Unique maps     : ${uniqueMapIds.size}`);
  console.log(`Zero-map nodes  : ${zeroMapNodes} (skipped phantom source nodes: ${skippedPhantomNodes})`);
  console.log(`Missing TW name : ${missingTw}`);
  console.log(`Missing place   : ${missingPlace}`);
  console.log(`Missing nodes   : ${missingNodes}`);

  const tierStats = (arr) =>
    [1, 2, 3, 4].map((t) => `T${t}=${arr.filter((i) => i.tier === t).length}`).join(', ');
  console.log(`MIN tiers       : ${tierStats(minExcl)}`);
  console.log(`BTN tiers       : ${tierStats(btnExcl)}`);
  console.log(`Patch 7.3 items : ${compiledItems.filter((i) => i.patch.startsWith('7.3')).map((i) => i.nameTw).join(', ')}`);
  console.log(`Sublime items   : ${compiledItems.filter((i) => i.isSublime).length}`);
  console.log(`No-check items  : ${compiledItems.filter((i) => i.noInGameCheckmark).length}`);

  const sampleNames = ['雲杉原木', '玄鐵礦', '破布木樹液塊', '藍線石原石', '雷石英', '菖蒲根'];
  console.log('\n=== Sample Location Verification ===');
  for (const nm of sampleNames) {
    const it = compiledItems.find((i) => i.nameTw === nm);
    if (!it) continue;
    const n = it.nodes[0];
    console.log(
      `  ${nm}: ${n?.zoneNameTw}${n?.subAreaNameTw ? `・${n.subAreaNameTw}` : ''} (${n?.x}, ${n?.y}) 傳送:${n?.aetheryteTw ?? '-'} [mapExp=${n?.mapExpansion}.0]`
    );
  }

  console.log('\n=== Achievement Counting Sanity Check ===');
  for (const checkId of [10099, 10335, 2, 5599]) {
    const it = compiledItems.find((i) => i.id === checkId);
    if (!it) continue;
    console.log(
      `  [${it.id}] ${it.nameTw}: jobs=${it.jobs.join('/')} isShared=${it.isShared} countsForAchievement=${it.countsForAchievement}`
    );
  }
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
