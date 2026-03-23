import * as path from 'path';
import * as fs from 'fs/promises';
import { v4 as uuidv4 } from 'uuid';
import { preprocessImage } from './image-processor';
import { recognizeImage } from './ocr-engine';
import { parseImageText } from './text-parser';
import { matchStation } from './station-matcher';
import { importExtractionPrices } from './import-service';
import { getSql } from '../db/index';
import { config } from '../config';
import type { OcrJob } from '../types/index';

const activeJobs = new Map<string, { cancel: boolean }>();

export interface JobStore {
  jobs: Map<string, OcrJob>;
}

export const jobStore: JobStore = {
  jobs: new Map(),
};

async function syncJobToDb(job: OcrJob): Promise<void> {
  const sql = getSql();
  await sql`
    UPDATE ocr_jobs SET
      status = ${job.status},
      processed_images = ${job.processedImages},
      successful_extractions = ${job.successfulExtractions},
      failed_extractions = ${job.failedExtractions},
      started_at = ${job.startedAt?.toISOString() ?? null},
      completed_at = ${job.completedAt?.toISOString() ?? null},
      error_message = ${job.errorMessage}
    WHERE id = ${job.id}
  `.catch((err: any) => console.error('[OCR] Failed to sync job to DB:', err));
}

export async function processJob(jobId: string): Promise<void> {
  const sql = getSql();
  const signal = { cancel: false };
  activeJobs.set(jobId, signal);

  const job = jobStore.jobs.get(jobId);
  if (!job) return;

  job.status = 'processing';
  job.startedAt = new Date();
  await syncJobToDb(job);

  const tempDir = path.join(config.storagePath, 'temp', jobId);
  await fs.mkdir(tempDir, { recursive: true });

  try {
    for (const imagePath of job.imagePaths) {
      if (signal.cancel) {
        job.status = 'cancelled';
        break;
      }

      const extractionId = uuidv4();
      const filename = path.basename(imagePath);
      const startTime = Date.now();

      // Insert extraction record
      await sql`
        INSERT INTO ocr_extractions (id, job_id, filename, storage_path, status, created_at, updated_at)
        VALUES (${extractionId}, ${jobId}, ${filename}, ${imagePath}, 'processing', NOW(), NOW())
      `;

      try {
        const processedPath = await preprocessImage(imagePath, tempDir);
        const ocrResult = await recognizeImage(processedPath);
        const parsed = parseImageText(ocrResult.text);
        const processingTimeMs = Date.now() - startTime;

        await sql`
          UPDATE ocr_extractions
          SET status = 'extracted',
              extracted_text = ${ocrResult.text},
              extracted_date = ${parsed.date?.toISOString() ?? null},
              confidence_score = ${parsed.confidence},
              processing_time_ms = ${processingTimeMs},
              updated_at = NOW()
          WHERE id = ${extractionId}
        `;

        // Match stations and store prices
        let allMatched = true;
        for (const row of parsed.rows) {
          const matchResult = await matchStation(row.stationName);

          // Map fuel type name to ID
          const fuelRows = await sql`
            SELECT id FROM fuel_types
            WHERE LOWER(name) LIKE ${'%' + row.fuelType.toLowerCase() + '%'}
               OR LOWER(abbreviation) LIKE ${'%' + row.fuelType.toLowerCase() + '%'}
            LIMIT 1
          `;
          const fuelTypeId = fuelRows[0]?.id ?? null;

          if (matchResult.stationIds.length === 0) allMatched = false;

          // Fan out: one price row per matched station (or one unmatched row)
          for (const stationId of matchResult.stationIds.length > 0
            ? matchResult.stationIds
            : [null]) {
            await sql`
              INSERT INTO ocr_extraction_prices (
                id, extraction_id, matched_station_id, raw_station_name,
                station_match_confidence, fuel_type_id, raw_fuel_type,
                price_pence, price_confidence, is_imported
              ) VALUES (
                ${uuidv4()}, ${extractionId}, ${stationId},
                ${row.stationName}, ${matchResult.confidence},
                ${fuelTypeId}, ${row.fuelType},
                ${row.pricePence}, ${Math.round(ocrResult.confidence)}, false
              )
            `;
          }
        }

        const matchedStatus = allMatched ? 'matched' : 'extracted';
        await sql`UPDATE ocr_extractions SET status = ${matchedStatus}, updated_at = NOW() WHERE id = ${extractionId}`;

        // Auto-import if confidence is high enough
        if (parsed.confidence >= config.autoImportThreshold) {
          await importExtractionPrices(extractionId);
          job.successfulExtractions++;
        }

        // Clean up processed file
        await fs.unlink(processedPath).catch(() => {});
      } catch (err: any) {
        console.error(`[OCR] Extraction ${extractionId} failed:`, err);
        await sql`
          UPDATE ocr_extractions
          SET status = 'failed', error_message = ${err.message}, updated_at = NOW()
          WHERE id = ${extractionId}
        `.catch(() => {});
        job.failedExtractions++;
      }

      job.processedImages++;
      await syncJobToDb(job);
    }

    if (!signal.cancel) {
      job.status = job.failedExtractions === 0 ? 'completed' : 'failed';
      job.completedAt = new Date();
      await syncJobToDb(job);
    }
  } catch (err: any) {
    console.error(`[OCR] Job ${jobId} failed:`, err);
    job.status = 'failed';
    job.errorMessage = err.message;
    job.completedAt = new Date();
    await syncJobToDb(job);
  } finally {
    activeJobs.delete(jobId);
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => {});
  }
}

export function cancelJob(jobId: string): boolean {
  const signal = activeJobs.get(jobId);
  if (!signal) return false;
  signal.cancel = true;
  const job = jobStore.jobs.get(jobId);
  if (job) job.status = 'cancelled';
  return true;
}
