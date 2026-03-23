-- Fix script for station types migration
-- Run this if the stations table still has station_type enum column

-- Step 1: Create station_types table FIRST (before adding FK)
CREATE TABLE IF NOT EXISTS "station_types" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" varchar(100) NOT NULL UNIQUE,
    "slug" varchar(100) NOT NULL UNIQUE,
    "is_active" boolean NOT NULL DEFAULT true,
    "display_order" integer NOT NULL DEFAULT 0,
    "created_at" timestamp NOT NULL DEFAULT now()
);

-- Step 2: Insert the 3 original types (if not exists)
INSERT INTO "station_types" ("id","name","slug","display_order")
VALUES
    ('11111111-0000-0000-0000-000000000001','Land','land',1),
    ('11111111-0000-0000-0000-000000000002','Boat','boat',2),
    ('11111111-0000-0000-0000-000000000003','Other','other',3)
ON CONFLICT ("id") DO NOTHING;

-- Step 3: Add station_type_id column (no FK constraint yet)
ALTER TABLE "stations" ADD COLUMN IF NOT EXISTS "station_type_id" uuid;

-- Step 4: Migrate data from old enum column
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000001' WHERE "station_type"='land';
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000002' WHERE "station_type"='boat';
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000003' WHERE "station_type"='other';

-- Step 5: Drop old column (this removes the dependency on the enum type)
ALTER TABLE "stations" DROP COLUMN IF EXISTS "station_type";

-- Step 6: Now add the FK constraint
ALTER TABLE "stations" DROP CONSTRAINT IF EXISTS "stations_station_type_id_fkey";
ALTER TABLE "stations" ADD CONSTRAINT "stations_station_type_id_fkey"
    FOREIGN KEY ("station_type_id") REFERENCES "station_types"("id") ON DELETE SET NULL;

-- Step 7: Drop old enum type (now safe because no columns depend on it)
DROP TYPE IF EXISTS "station_type";

-- Step 8: Create junction table
CREATE TABLE IF NOT EXISTS "station_type_fuel_types" (
    "station_type_id" uuid NOT NULL REFERENCES "station_types"("id") ON DELETE CASCADE,
    "fuel_type_id" uuid NOT NULL REFERENCES "fuel_types"("id") ON DELETE CASCADE,
    PRIMARY KEY ("station_type_id","fuel_type_id")
);
