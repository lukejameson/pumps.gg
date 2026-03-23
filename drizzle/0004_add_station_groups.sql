-- Create station_groups table
CREATE TABLE IF NOT EXISTS "station_groups" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "name" varchar(200) NOT NULL,
  "description" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp NOT NULL DEFAULT now(),
  "updated_at" timestamp NOT NULL DEFAULT now()
);

-- Create indexes for station_groups
CREATE INDEX IF NOT EXISTS "station_groups_name_idx" ON "station_groups"("name");
CREATE INDEX IF NOT EXISTS "station_groups_is_active_idx" ON "station_groups"("is_active");

-- Add group_id to stations table
ALTER TABLE "stations" ADD COLUMN IF NOT EXISTS "group_id" uuid REFERENCES "station_groups"("id") ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS "stations_group_id_idx" ON "stations"("group_id");
