import Fuse from 'fuse.js';
import type { MatchResult } from '../types/index';

interface StationRecord {
  id: string;
  name: string;
}

interface MappingRecord {
  id: string;
  rawNamePattern: string;
  stationId: string | null;
  groupId: string | null;
  matchType: 'exact' | 'contains' | 'fuzzy';
  priority: number;
}

let stationsCache: StationRecord[] | null = null;
let mappingsCache: MappingRecord[] | null = null;
let groupStationsCache: Map<string, string[]> | null = null;
let fuse: Fuse<StationRecord> | null = null;

async function loadCache(): Promise<void> {
  const sql = (await import('../db/index')).getSql();

  const stationRows = await sql`SELECT id, name, group_id FROM stations WHERE is_active = true ORDER BY name`;
  stationsCache = stationRows.map((r: any) => ({ id: r.id, name: r.name }));

  // Build group → stations map
  groupStationsCache = new Map<string, string[]>();
  for (const r of stationRows) {
    if (r.group_id) {
      const existing = groupStationsCache.get(r.group_id) ?? [];
      existing.push(r.id);
      groupStationsCache.set(r.group_id, existing);
    }
  }

  const mappingRows = await sql`SELECT id, raw_name_pattern, station_id, group_id, match_type, priority FROM ocr_station_mappings ORDER BY priority ASC`;
  mappingsCache = mappingRows.map((r: any) => ({
    id: r.id,
    rawNamePattern: r.raw_name_pattern,
    stationId: r.station_id ?? null,
    groupId: r.group_id ?? null,
    matchType: r.match_type,
    priority: r.priority,
  }));

  fuse = new Fuse(stationsCache, {
    keys: ['name'],
    threshold: 0.4,
    includeScore: true,
  });
}

function resolveStationIds(mapping: MappingRecord): string[] {
  if (mapping.stationId) return [mapping.stationId];
  if (mapping.groupId) return groupStationsCache?.get(mapping.groupId) ?? [];
  return [];
}

export async function refreshCache(): Promise<void> {
  stationsCache = null;
  mappingsCache = null;
  groupStationsCache = null;
  fuse = null;
  await loadCache();
}

export async function matchStation(rawName: string): Promise<MatchResult> {
  if (!stationsCache || !mappingsCache || !fuse) {
    await loadCache();
  }

  const normalized = rawName.trim().toLowerCase();

  // 1. Check exact mappings
  const exactMapping = mappingsCache!.find(
    (m) => m.matchType === 'exact' && m.rawNamePattern.toLowerCase() === normalized
  );
  if (exactMapping) {
    const stationIds = resolveStationIds(exactMapping);
    if (stationIds.length > 0) return { stationIds, confidence: 100 };
  }

  // 2. Check contains mappings
  const containsMapping = mappingsCache!.find(
    (m) => m.matchType === 'contains' && normalized.includes(m.rawNamePattern.toLowerCase())
  );
  if (containsMapping) {
    const stationIds = resolveStationIds(containsMapping);
    if (stationIds.length > 0) return { stationIds, confidence: 90 };
  }

  // 3. Fuzzy match via Fuse.js
  const results = fuse!.search(rawName);
  if (results.length > 0) {
    const best = results[0];
    const confidence = Math.round((1 - (best.score ?? 1)) * 100);
    if (confidence >= 40) {
      if (confidence >= 70) {
        await autoSaveMapping(rawName.trim(), best.item.id);
      }
      return { stationIds: [best.item.id], confidence };
    }
  }

  return { stationIds: [], confidence: 0 };
}

async function autoSaveMapping(rawName: string, stationId: string): Promise<void> {
  // Skip if already mapped exactly
  const alreadyMapped = mappingsCache!.some(
    (m) => m.matchType === 'exact' && m.rawNamePattern.toLowerCase() === rawName.toLowerCase()
  );
  if (alreadyMapped) return;

  try {
    const { getSql } = await import('../db/index');
    const { v4: uuidv4 } = await import('uuid');
    const sql = getSql();
    const id = uuidv4();
    await sql`
      INSERT INTO ocr_station_mappings (id, raw_name_pattern, station_id, match_type, priority, created_at)
      VALUES (${id}, ${rawName}, ${stationId}, 'exact', 50, NOW())
    `;
    // Update in-memory cache immediately — no full reload needed
    mappingsCache!.push({ id, rawNamePattern: rawName, stationId, groupId: null, matchType: 'exact', priority: 50 });
    console.log(`[OCR] Auto-mapped "${rawName}" → station ${stationId}`);
  } catch (err: any) {
    console.warn(`[OCR] Failed to auto-save mapping for "${rawName}":`, err.message);
  }
}
