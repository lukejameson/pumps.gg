-- Rename 'official' role to 'provider'
-- First add the new value to the enum
ALTER TYPE "user_role" ADD VALUE IF NOT EXISTS 'provider';

-- Add submitted_by_role column to prices table
ALTER TABLE "prices" ADD COLUMN IF NOT EXISTS "submitted_by_role" "user_role" DEFAULT 'user' NOT NULL;

-- Migrate existing 'official' users to 'provider'
UPDATE "users" SET "role" = 'provider' WHERE "role" = 'official';

-- Note: To fully remove 'official' from the enum, a more complex migration is needed.
-- This would require: creating a new enum, converting the column, dropping old enum, renaming new enum.
-- For now, 'official' remains in the enum but is no longer used by the application.
