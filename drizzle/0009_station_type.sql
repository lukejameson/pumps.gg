CREATE TYPE station_type AS ENUM ('land', 'boat', 'other');
ALTER TABLE stations ADD COLUMN station_type station_type NOT NULL DEFAULT 'land';
