ALTER TABLE ocr_station_mappings
  ALTER COLUMN station_id DROP NOT NULL;

ALTER TABLE ocr_station_mappings
  ADD COLUMN group_id UUID REFERENCES station_groups(id) ON DELETE CASCADE;

CREATE INDEX ocr_station_mappings_group_id_idx ON ocr_station_mappings(group_id);
