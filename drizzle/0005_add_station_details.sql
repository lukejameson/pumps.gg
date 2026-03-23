-- Add new columns to stations table
ALTER TABLE "stations"
  ADD COLUMN IF NOT EXISTS "phone_number" varchar(20),
  ADD COLUMN IF NOT EXISTS "amenities" jsonb,
  ADD COLUMN IF NOT EXISTS "opening_hours" jsonb;

-- Create index on phone_number for searchability
CREATE INDEX IF NOT EXISTS "stations_phone_number_idx" ON "stations"("phone_number");

-- Create station_photos table for storing photo metadata
CREATE TABLE IF NOT EXISTS "station_photos" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "station_id" uuid NOT NULL REFERENCES "stations"("id") ON DELETE CASCADE,
  "filename" varchar(255) NOT NULL,
  "original_name" varchar(255),
  "mime_type" varchar(100) NOT NULL,
  "size" integer NOT NULL,
  "is_primary" boolean NOT NULL DEFAULT false,
  "created_at" timestamp NOT NULL DEFAULT now()
);

-- Create index on station_id for photo lookups
CREATE INDEX IF NOT EXISTS "station_photos_station_id_idx" ON "station_photos"("station_id");
