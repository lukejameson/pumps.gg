import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import * as fs from 'fs';
import { config } from './config';
import { healthRouter } from './routes/health';
import { uploadRouter } from './routes/upload';
import { jobsRouter } from './routes/jobs';
import { extractionsRouter } from './routes/extractions';
import { mappingsRouter } from './routes/mappings';
import { jobStore } from './services/batch-processor';
import { getSql } from './db/index';
import type { OcrJob } from './types/index';

const app = express();

app.use(cors());
app.use(express.json());

// Ensure storage dir exists
if (!fs.existsSync(config.storagePath)) {
  fs.mkdirSync(config.storagePath, { recursive: true });
}

app.use('/health', healthRouter);
app.use('/upload', uploadRouter);
app.use('/jobs', jobsRouter);
app.use('/extractions', extractionsRouter);
app.use('/mappings', mappingsRouter);

app.listen(config.port, async () => {
  console.log(`OCR Service listening on port ${config.port}`);

  // Restore jobs from DB on startup
  try {
    const sql = getSql();
    // Mark any jobs that were mid-processing when service died
    await sql`UPDATE ocr_jobs SET status = 'failed', error_message = 'Service restarted' WHERE status = 'processing'`;
    // Load pending jobs into memory so they can be started
    const rows = await sql`SELECT * FROM ocr_jobs WHERE status = 'pending'`;
    for (const r of rows) {
      const job: OcrJob = {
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
      jobStore.jobs.set(job.id, job);
    }
    console.log(`[OCR] Restored ${rows.length} pending job(s) from DB`);
  } catch (err) {
    console.warn('[OCR] Could not restore jobs from DB (migration may not be run yet):', (err as any).message);
  }
});

export default app;
