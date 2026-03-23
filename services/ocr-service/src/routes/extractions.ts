import { Router, Request, Response } from 'express';
import { getSql } from '../db/index';
import { importExtractionPrices } from '../services/import-service';
import { jobStore, processJob } from '../services/batch-processor';
import { v4 as uuidv4 } from 'uuid';
import type { OcrJob } from '../types/index';

export const extractionsRouter = Router();

extractionsRouter.get('/', async (req: Request, res: Response) => {
  try {
    const sql = getSql();
    const jobId = req.query.job_id as string | undefined;
    const rows = jobId
      ? await sql`SELECT * FROM ocr_extractions WHERE job_id = ${jobId} ORDER BY created_at ASC`
      : await sql`SELECT * FROM ocr_extractions ORDER BY created_at DESC LIMIT 200`;
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

extractionsRouter.get('/:id', async (req: Request, res: Response) => {
  try {
    const sql = getSql();
    const rows = await sql`SELECT * FROM ocr_extractions WHERE id = ${req.params.id}`;
    if (rows.length === 0) {
      res.status(404).json({ error: 'Extraction not found' });
      return;
    }
    const prices = await sql`
      SELECT * FROM ocr_extraction_prices WHERE extraction_id = ${req.params.id}
    `;
    res.json({ ...rows[0], prices });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

extractionsRouter.post('/:id/import', async (req: Request, res: Response) => {
  try {
    const count = await importExtractionPrices(req.params.id);
    res.json({ imported: count });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

extractionsRouter.post('/:id/reprocess', async (req: Request, res: Response) => {
  try {
    const sql = getSql();
    const rows = await sql`SELECT * FROM ocr_extractions WHERE id = ${req.params.id}`;
    if (rows.length === 0) {
      res.status(404).json({ error: 'Extraction not found' });
      return;
    }
    const extraction = rows[0];

    // Create a one-image job for reprocessing
    const job: OcrJob = {
      id: uuidv4(),
      name: `Reprocess: ${extraction.filename}`,
      status: 'pending',
      totalImages: 1,
      processedImages: 0,
      successfulExtractions: 0,
      failedExtractions: 0,
      createdAt: new Date(),
      startedAt: null,
      completedAt: null,
      errorMessage: null,
      createdBy: null,
      imagePaths: [extraction.storage_path],
    };

    jobStore.jobs.set(job.id, job);

    processJob(job.id).catch((err) => {
      job.status = 'failed';
      job.errorMessage = err.message;
    });

    res.json({ message: 'Reprocessing started', jobId: job.id });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});
