CREATE TABLE IF NOT EXISTS "station_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(200) NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "station_photos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"station_id" uuid NOT NULL,
	"filename" varchar(255) NOT NULL,
	"original_name" varchar(255),
	"mime_type" varchar(100) NOT NULL,
	"size" integer NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "stations" ADD COLUMN "group_id" uuid;--> statement-breakpoint
ALTER TABLE "stations" ADD COLUMN "phone_number" varchar(20);--> statement-breakpoint
ALTER TABLE "stations" ADD COLUMN "amenities" jsonb;--> statement-breakpoint
ALTER TABLE "stations" ADD COLUMN "opening_hours" jsonb;--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "station_photos" ADD CONSTRAINT "station_photos_station_id_stations_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."stations"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "station_groups_name_idx" ON "station_groups" USING btree ("name");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "station_groups_is_active_idx" ON "station_groups" USING btree ("is_active");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "station_photos_station_id_idx" ON "station_photos" USING btree ("station_id");--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "stations" ADD CONSTRAINT "stations_group_id_station_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."station_groups"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "stations_group_id_idx" ON "stations" USING btree ("group_id");