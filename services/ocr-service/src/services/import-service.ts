import { getSql } from '../db/index';
import { config } from '../config';
import { v4 as uuidv4 } from 'uuid';

async function getSystemUserId(): Promise<string> {
  const sql = getSql();
  const rows = await sql`SELECT id FROM users WHERE role = 'admin' ORDER BY created_at ASC LIMIT 1`;
  if (rows.length === 0) throw new Error('No admin user found for OCR import');
  return rows[0].id;
}

export async function importExtractionPrices(extractionId: string): Promise<number> {
  const sql = getSql();
  const userId = await getSystemUserId();

  const priceRows = await sql`
    SELECT ep.*, e.extracted_date
    FROM ocr_extraction_prices ep
    JOIN ocr_extractions e ON e.id = ep.extraction_id
    WHERE ep.extraction_id = ${extractionId}
      AND ep.is_imported = false
      AND ep.matched_station_id IS NOT NULL
      AND ep.fuel_type_id IS NOT NULL
      AND ep.station_match_confidence >= 40
  `;

  let imported = 0;
  for (const row of priceRows) {
    const priceId = uuidv4();
    const observedAt = row.extracted_date ? new Date(row.extracted_date).toISOString() : new Date().toISOString();

    await sql`
      INSERT INTO prices (
        id, station_id, fuel_type_id, user_id, price_pence,
        is_official, automated_verified, verified_by_votes,
        observed_at, submitted_at, submitted_by_role,
        ocr_extraction_id, is_from_ocr
      ) VALUES (
        ${priceId}, ${row.matched_station_id}, ${row.fuel_type_id}, ${userId},
        ${row.price_pence}, true, true, false,
        ${observedAt}, NOW(), 'provider',
        ${extractionId}, true
      )
    `;

    await sql`
      UPDATE ocr_extraction_prices SET is_imported = true, price_id = ${priceId}
      WHERE id = ${row.id}
    `;

    imported++;
  }

  await sql`
    UPDATE ocr_extractions SET status = 'imported' WHERE id = ${extractionId}
  `;

  return imported;
}
