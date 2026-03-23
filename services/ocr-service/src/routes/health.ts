import { Router } from 'express';
import { getSql } from '../db/index';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res) => {
  try {
    const sql = getSql();
    await sql`SELECT 1`;
    res.json({ status: 'ok', db: 'connected' });
  } catch {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});
