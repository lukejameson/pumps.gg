import { Router, Request, Response } from 'express';
import { getSql } from '../db/index';
import { matchStation, refreshCache } from '../services/station-matcher';
import { v4 as uuidv4 } from 'uuid';

export const mappingsRouter = Router();

mappingsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const sql = getSql();
    const rows = await sql`
      SELECT m.*, s.name as station_name, sg.name as group_name
      FROM ocr_station_mappings m
      LEFT JOIN stations s ON s.id = m.station_id
      LEFT JOIN station_groups sg ON sg.id = m.group_id
      ORDER BY m.priority ASC
    `;
    res.json(rows.map((r: any) => ({
      id: r.id,
      rawNamePattern: r.raw_name_pattern,
      stationId: r.station_id ?? null,
      stationName: r.station_name ?? null,
      groupId: r.group_id ?? null,
      groupName: r.group_name ?? null,
      matchType: r.match_type,
      priority: r.priority,
    })));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

mappingsRouter.post('/', async (req: Request, res: Response) => {
  const { rawNamePattern, stationId, groupId, matchType, priority } = req.body;
  if (!rawNamePattern || !matchType) {
    res.status(400).json({ error: 'rawNamePattern and matchType are required' });
    return;
  }
  if (!stationId && !groupId) {
    res.status(400).json({ error: 'Either stationId or groupId must be provided' });
    return;
  }
  if (stationId && groupId) {
    res.status(400).json({ error: 'Provide either stationId or groupId, not both' });
    return;
  }
  try {
    const sql = getSql();
    const id = uuidv4();
    await sql`
      INSERT INTO ocr_station_mappings (id, raw_name_pattern, station_id, group_id, match_type, priority, created_at)
      VALUES (${id}, ${rawNamePattern}, ${stationId ?? null}, ${groupId ?? null}, ${matchType}, ${priority ?? 100}, NOW())
    `;
    await refreshCache();
    res.status(201).json({ id, rawNamePattern, stationId: stationId ?? null, groupId: groupId ?? null, matchType, priority: priority ?? 100 });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

mappingsRouter.delete('/:id', async (req: Request, res: Response) => {
  try {
    const sql = getSql();
    await sql`DELETE FROM ocr_station_mappings WHERE id = ${req.params.id}`;
    await refreshCache();
    res.json({ message: 'Mapping deleted' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

mappingsRouter.post('/test', async (req: Request, res: Response) => {
  const { rawName } = req.body;
  if (!rawName) {
    res.status(400).json({ error: 'rawName is required' });
    return;
  }
  try {
    const result = await matchStation(rawName);
    if (result.stationIds.length === 1) {
      const sql = getSql();
      const rows = await sql`SELECT name FROM stations WHERE id = ${result.stationIds[0]}`;
      res.json({ ...result, stationId: result.stationIds[0], stationName: rows[0]?.name ?? null });
    } else {
      res.json({ ...result, stationId: result.stationIds[0] ?? null, stationName: null });
    }
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
