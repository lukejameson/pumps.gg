-- Create station_types table
CREATE TABLE "station_types" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "name" varchar(100) NOT NULL UNIQUE,
    "slug" varchar(100) NOT NULL UNIQUE,
    "is_active" boolean NOT NULL DEFAULT true,
    "display_order" integer NOT NULL DEFAULT 0,
    "created_at" timestamp NOT NULL DEFAULT now()
);

-- Seed original 3 types with fixed UUIDs
INSERT INTO "station_types" ("id","name","slug","display_order") VALUES
    ('11111111-0000-0000-0000-000000000001','Land','land',1),
    ('11111111-0000-0000-0000-000000000002','Boat','boat',2),
    ('11111111-0000-0000-0000-000000000003','Other','other',3);

-- Add FK column to stations (nullable)
ALTER TABLE "stations" ADD COLUMN "station_type_id" uuid REFERENCES "station_types"("id") ON DELETE SET NULL;

-- Migrate data from old enum column
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000001' WHERE "station_type"='land';
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000002' WHERE "station_type"='boat';
UPDATE "stations" SET "station_type_id"='11111111-0000-0000-0000-000000000003' WHERE "station_type"='other';

-- Drop old column and enum type
ALTER TABLE "stations" DROP COLUMN "station_type";
DROP TYPE IF EXISTS "station_type";

-- Create junction table
CREATE TABLE "station_type_fuel_types" (
    "station_type_id" uuid NOT NULL REFERENCES "station_types"("id") ON DELETE CASCADE,
    "fuel_type_id" uuid NOT NULL REFERENCES "fuel_types"("id") ON DELETE CASCADE,
    PRIMARY KEY ("station_type_id","fuel_type_id")
);
