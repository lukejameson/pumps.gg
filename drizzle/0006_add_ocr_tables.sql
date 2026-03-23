-- OCR job status and extraction status enums
CREATE TYPE ocr_job_status AS ENUM ('pending', 'processing', 'completed', 'failed', 'cancelled');
CREATE TYPE ocr_extraction_status AS ENUM ('pending', 'processing', 'extracted', 'matched', 'imported', 'failed');
CREATE TYPE ocr_mapping_match_type AS ENUM ('exact', 'contains', 'fuzzy');

-- OCR Jobs table
CREATE TABLE IF NOT EXISTS ocr_jobs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  status ocr_job_status NOT NULL DEFAULT 'pending',
  total_images INTEGER NOT NULL DEFAULT 0,
  processed_images INTEGER NOT NULL DEFAULT 0,
  successful_extractions INTEGER NOT NULL DEFAULT 0,
  failed_extractions INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  error_message TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL
);

-- OCR Extractions table
CREATE TABLE IF NOT EXISTS ocr_extractions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id UUID NOT NULL REFERENCES ocr_jobs(id) ON DELETE CASCADE,
  filename VARCHAR(255) NOT NULL,
  storage_path VARCHAR(500) NOT NULL,
  status ocr_extraction_status NOT NULL DEFAULT 'pending',
  extracted_text TEXT,
  extracted_date DATE,
  confidence_score INTEGER,
  error_message TEXT,
  processing_time_ms INTEGER,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- OCR Extraction Prices table
CREATE TABLE IF NOT EXISTS ocr_extraction_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  extraction_id UUID NOT NULL REFERENCES ocr_extractions(id) ON DELETE CASCADE,
  matched_station_id UUID REFERENCES stations(id) ON DELETE SET NULL,
  raw_station_name VARCHAR(255) NOT NULL,
  station_match_confidence INTEGER,
  fuel_type_id UUID REFERENCES fuel_types(id) ON DELETE SET NULL,
  raw_fuel_type VARCHAR(100) NOT NULL,
  price_pence DECIMAL(8, 1) NOT NULL,
  price_confidence INTEGER,
  is_imported BOOLEAN NOT NULL DEFAULT false,
  price_id UUID REFERENCES prices(id) ON DELETE SET NULL
);

-- OCR Station Mappings table
CREATE TABLE IF NOT EXISTS ocr_station_mappings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  raw_name_pattern VARCHAR(255) NOT NULL,
  station_id UUID NOT NULL REFERENCES stations(id) ON DELETE CASCADE,
  match_type ocr_mapping_match_type NOT NULL DEFAULT 'exact',
  priority INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Add OCR columns to prices table
ALTER TABLE prices ADD COLUMN IF NOT EXISTS ocr_extraction_id UUID REFERENCES ocr_extractions(id) ON DELETE SET NULL;
ALTER TABLE prices ADD COLUMN IF NOT EXISTS is_from_ocr BOOLEAN NOT NULL DEFAULT false;

-- Indexes
CREATE INDEX IF NOT EXISTS ocr_extractions_job_id_idx ON ocr_extractions(job_id);
CREATE INDEX IF NOT EXISTS ocr_extraction_prices_extraction_id_idx ON ocr_extraction_prices(extraction_id);
CREATE INDEX IF NOT EXISTS ocr_station_mappings_station_id_idx ON ocr_station_mappings(station_id);
CREATE INDEX IF NOT EXISTS prices_ocr_extraction_id_idx ON prices(ocr_extraction_id);
