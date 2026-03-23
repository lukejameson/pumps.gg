import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { jobStore, processJob, cancelJob } from '../services/batch-processor';
import { getSql } from '../db/index';
import type { OcrJob } from '../types/index';

export const jobsRouter = Router();

function rowToJob(r: any): OcrJob {
  return {
    id: r.id,
    name: r.name,
    status: r.status,
    totalImages: r.total_images,
    processedImages: r.processed_images,
    successfulExtractions: r.successful_extractions,
    failedExtractions: r.failed_extractions,
    createdAt: new Date(r.created_at),
    startedAt: r.started_at ? new Date(r.started_at) : null,
    completedAt: r.completed_at ? new Date(r.completed_at) : null,
    errorMessage: r.error_message ?? null,
    createdBy: r.created_by ?? null,
    imagePaths: JSON.parse(r.image_paths ?? '[]'),
  };
}

jobsRouter.get('/', async (_req: Request, res: Response) => {
  try {
    const sql = getSql();
    const rows = await sql`SELECT * FROM ocr_jobs ORDER BY created_at DESC`;
    // Merge with in-memory state for active jobs (live counters)
    const jobs = rows.map((r: any) => {
      const live = jobStore.jobs.get(r.id);
      return live ?? rowToJob(r);
    });
    res.json(jobs);
  } catch {
    // Fallback to memory if DB unavailable
    const jobs = Array.from(jobStore.jobs.values()).sort(
      (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
    );
    res.json(jobs);
  }
});

jobsRouter.get('/:id', async (req: Request, res: Response) => {
  const live = jobStore.jobs.get(req.params.id);
  if (live) { res.json(live); return; }

  try {
    const sql = getSql();
    const rows = await sql`SELECT * FROM ocr_jobs WHERE id = ${req.params.id}`;
    if (rows.length === 0) { res.status(404).json({ error: 'Job not found' }); return; }
    res.json(rowToJob(rows[0]));
  } catch {
    res.status(404).json({ error: 'Job not found' });
  }
});

jobsRouter.post('/', async (req: Request, res: Response) => {
  const { name, imagePaths, createdBy } = req.body;
  if (!name || !imagePaths || !Array.isArray(imagePaths) || imagePaths.length === 0) {
    res.status(400).json({ error: 'name and imagePaths[] are required' });
    return;
  }

  const job: OcrJob = {
    id: uuidv4(),
    name,
    status: 'pending',
    totalImages: imagePaths.length,
    processedImages: 0,
    successfulExtractions: 0,
    failedExtractions: 0,
    createdAt: new Date(),
    startedAt: null,
    completedAt: null,
    errorMessage: null,
    createdBy: createdBy ?? null,
    imagePaths,
  };

  try {
    const sql = getSql();
    await sql`
      INSERT INTO ocr_jobs (id, name, status, total_images, processed_images,
        successful_extractions, failed_extractions, created_at, created_by, image_paths)
      VALUES (${job.id}, ${job.name}, 'pending', ${job.totalImages}, 0, 0, 0,
        ${job.createdAt.toISOString()}, ${job.createdBy}, ${JSON.stringify(imagePaths)})
    `;
  } catch (err) {
    console.error('[OCR] Failed to persist job to DB:', err);
  }

  jobStore.jobs.set(job.id, job);
  res.status(201).json(job);
});

jobsRouter.post('/:id/process', async (req: Request, res: Response) => {
  let job = jobStore.jobs.get(req.params.id);

  if (!job) {
    // Try to restore from DB
    try {
      const sql = getSql();
      const rows = await sql`SELECT * FROM ocr_jobs WHERE id = ${req.params.id}`;
      if (rows.length === 0) { res.status(404).json({ error: 'Job not found' }); return; }
      job = rowToJob(rows[0]);
      jobStore.jobs.set(job.id, job);
    } catch {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
  }

  if (job.status !== 'pending') {
    res.status(409).json({ error: `Job is already ${job.status}` });
    return;
  }

  processJob(job.id).catch((err) => {
    console.error(`[OCR] Unhandled error in job ${job!.id}:`, err);
    job!.status = 'failed';
    job!.errorMessage = err.message;
  });

  res.json({ message: 'Processing started', jobId: job.id });
});

jobsRouter.post('/:id/retry', async (req: Request, res: Response) => {
  let job = jobStore.jobs.get(req.params.id);

  if (!job) {
    try {
      const sql = getSql();
      const rows = await sql`SELECT * FROM ocr_jobs WHERE id = ${req.params.id}`;
      if (rows.length === 0) { res.status(404).json({ error: 'Job not found' }); return; }
      job = rowToJob(rows[0]);
      jobStore.jobs.set(job.id, job);
    } catch {
      res.status(404).json({ error: 'Job not found' });
      return;
    }
  }

  if (job.status !== 'failed' && job.status !== 'cancelled') {
    res.status(409).json({ error: `Cannot retry a job with status: ${job.status}` });
    return;
  }

  job.status = 'pending';
  job.processedImages = 0;
  job.successfulExtractions = 0;
  job.failedExtractions = 0;
  job.startedAt = null;
  job.completedAt = null;
  job.errorMessage = null;

  try {
    const sql = getSql();
    await sql`
      UPDATE ocr_jobs SET status = 'pending', processed_images = 0,
        successful_extractions = 0, failed_extractions = 0,
        started_at = NULL, completed_at = NULL, error_message = NULL
      WHERE id = ${job.id}
    `;
  } catch (err) {
    console.error('[OCR] Failed to reset job in DB:', err);
  }

  processJob(job.id).catch((err) => {
    job!.status = 'failed';
    job!.errorMessage = err.message;
  });

  res.json({ message: 'Job retrying', jobId: job.id });
});

jobsRouter.delete('/:id', async (req: Request, res: Response) => {
  const job = jobStore.jobs.get(req.params.id);
  if (!job) {
    res.status(404).json({ error: 'Job not found' });
    return;
  }
  const cancelled = cancelJob(req.params.id);
  if (!cancelled && job.status === 'pending') {
    job.status = 'cancelled';
  }

  try {
    const sql = getSql();
    await sql`UPDATE ocr_jobs SET status = ${job.status} WHERE id = ${job.id}`;
  } catch (err) {
    console.error('[OCR] Failed to update job status in DB:', err);
  }

  res.json({ message: 'Job cancelled', jobId: req.params.id });
});
