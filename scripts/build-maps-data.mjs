import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const GATHERING_FILE = path.resolve(__dirname, '../src/data/gathering-data.json');
const FISHING_FILE = path.resolve(__dirname, '../src/data/fishing-data.json');
const OUT_FILE = path.resolve(__dirname, '../src/data/maps-data.json');

const TC_BASE = 'https://raw.githubusercontent.com/ffxiv-teamcraft/ffxiv-teamcraft/staging/libs/data/src/lib/json';
const DM_BASE = 'https://raw.githubusercontent.com/thewakingsands/ffxiv-datamining-tc/main';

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

function round1(n) {
  return Math.round(n * 10) / 10;
}

async function probeUrl(url) {
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return `${res.status} (${res.headers.get('content-type') || 'no-ct'})`;
  } catch (err) {
    return `ERR: ${err.message}`;
  }
}

async function main() {
  const [gRaw, fRaw] = await Promise.all([
    readFile(GATHERING_FILE, 'utf8'),
    readFile(FISHING_FILE, 'utf8'),
  ]);
  const gathering = JSON.parse(gRaw);
  const fishing = JSON.parse(fRaw);

  const referencedMapIds = new Set();
  for (const it of gathering.items) {
    for (const n of it.nodes) {
      if (n.mapId > 0) referencedMapIds.add(Number(n.mapId));
    }
  }
  for (const sp of fishing.spots) {
    if (sp.mapId > 0) referencedMapIds.add(Number(sp.mapId));
  }
  console.log(`Referenced mapIds: ${referencedMapIds.size}`);

  const [mapCsv, placeNameCsv, aetheryteCsv, aetherytesJson] = await Promise.all([
    fetchText(`${DM_BASE}/Map.csv`),
    fetchText(`${DM_BASE}/PlaceName.csv`),
    fetchText(`${DM_BASE}/Aetheryte.csv`),
    fetchJson(`${TC_BASE}/aetherytes.json`),
  ]);

  // PlaceName.csv
  const placeRows = parseCsvRows(placeNameCsv);
  const placeHeader = placeRows[1] || [];
  const idxPlaceName = placeHeader.indexOf('Name');
  const placeNameById = new Map();
  for (let i = 3; i < placeRows.length; i++) {
    const r = placeRows[i];
    const id = Number(r[0]);
    const name = (r[idxPlaceName] || '').trim();
    if (!Number.isNaN(id) && name) placeNameById.set(id, name);
  }

  // Aetheryte.csv -> official TC name
  const aethRows = parseCsvRows(aetheryteCsv);
  const aethHeader = aethRows[1] || [];
  const idxAethPlace = aethHeader.indexOf('PlaceName');
  const aethNameById = new Map();
  for (let i = 3; i < aethRows.length; i++) {
    const r = aethRows[i];
    const id = Number(r[0]);
    const placeId = Number(r[idxAethPlace]);
    const name = placeNameById.get(placeId);
    if (!Number.isNaN(id) && name) aethNameById.set(id, name);
  }

  // Group type === 0 main aetherytes by mapId
  const aethByMap = new Map();
  for (const a of aetherytesJson) {
    if (a.type !== 0 || !referencedMapIds.has(Number(a.map))) continue;
    const mapId = Number(a.map);
    const nameTw = aethNameById.get(Number(a.id)) || placeNameById.get(Number(a.nameid)) || '';
    if (!nameTw) continue;
    if (!aethByMap.has(mapId)) aethByMap.set(mapId, []);
    aethByMap.get(mapId).push({
      id: Number(a.id),
      nameTw,
      x: round1(Number(a.x) || 0),
      y: round1(Number(a.y) || 0),
    });
  }

  // Map.csv -> id, nameTw, path, sizeFactor, aetherytes
  const mapRows = parseCsvRows(mapCsv);
  const mapHeader = mapRows[1] || [];
  const idxMapKey = mapHeader.indexOf('Id');
  const idxMapSize = mapHeader.indexOf('SizeFactor');
  const idxMapPlace = mapHeader.indexOf('PlaceName');
  if (idxMapKey < 0 || idxMapSize < 0 || idxMapPlace < 0) {
    throw new Error(`Unexpected Map.csv headers: ${mapHeader.join(', ')}`);
  }

  const maps = {};
  let missingPath = 0;
  for (let i = 3; i < mapRows.length; i++) {
    const r = mapRows[i];
    const mapId = Number(r[0]);
    if (!referencedMapIds.has(mapId)) continue;
    const mapPath = (r[idxMapKey] || '').trim();
    const sizeFactor = Number(r[idxMapSize]) || 100;
    const placeId = Number(r[idxMapPlace]);
    const nameTw = placeNameById.get(placeId) || '';
    if (!mapPath) missingPath++;

    maps[String(mapId)] = {
      id: mapId,
      nameTw,
      path: mapPath,
      sizeFactor,
      aetherytes: aethByMap.get(mapId) || [],
    };
  }

  const missingMapIds = [...referencedMapIds].filter((id) => !maps[String(id)]);
  if (missingMapIds.length > 0) {
    console.warn('Missing mapIds in Map.csv:', missingMapIds);
  }

  const output = {
    generatedAt: new Date().toISOString(),
    maps,
  };

  await mkdir(path.dirname(OUT_FILE), { recursive: true });
  await writeFile(OUT_FILE, JSON.stringify(output), 'utf8');

  const sizeKb = (Buffer.byteLength(JSON.stringify(output), 'utf8') / 1024).toFixed(1);
  console.log(`\n=== Maps Data Build Summary ===`);
  console.log(`Output file   : ${OUT_FILE} (${sizeKb} KB)`);
  console.log(`Total maps    : ${Object.keys(maps).length} / ${referencedMapIds.size}`);
  console.log(`Missing path  : ${missingPath}`);
  console.log(`Total aeth    : ${Object.values(maps).reduce((sum, m) => sum + m.aetherytes.length, 0)}`);

  // Probe image URLs on sample maps (2.0 mapId=15, and latest 7.0 map)
  const sortedIds = Object.keys(maps).map(Number).sort((a, b) => a - b);
  const sampleIds = [15, sortedIds[sortedIds.length - 1]].filter((id) => maps[String(id)]?.path);
  console.log('\n=== Sample Map CDN Probes ===');
  for (const id of sampleIds) {
    const m = maps[String(id)];
    const [folder, sub] = m.path.split('/');
    console.log(`Map [${id}] ${m.nameTw} (${m.path}, sizeFactor=${m.sizeFactor}):`);
    console.log(`  xivapi v2 (no fmt)  : ${await probeUrl(`https://v2.xivapi.com/api/asset/map/${m.path}`)}`);
    console.log(`  xivapi v2 (jpg)     : ${await probeUrl(`https://v2.xivapi.com/api/asset/map/${m.path}?format=jpg`)}`);
    console.log(`  xivapi v2 (png)     : ${await probeUrl(`https://v2.xivapi.com/api/asset/map/${m.path}?format=png`)}`);
    console.log(`  cafemaker jpg       : ${await probeUrl(`https://cafemaker.wakingsands.com/m/${folder}/${folder}.${sub}.jpg`)}`);
    console.log(`  xivapi legacy jpg   : ${await probeUrl(`https://xivapi.com/m/${folder}/${folder}.${sub}.jpg`)}`);
    console.log(`  teamcraft/garland   : ${await probeUrl(`https://cdn.ffxivteamcraft.com/assets/maps/${folder}/${folder}.${sub}.jpg`)}`);
  }
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
