-- AlterTable
ALTER TABLE "tasks" ADD COLUMN IF NOT EXISTS "assigneeIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- Backfill existing tasks assigneeIds with assigneeId if present
UPDATE "tasks" SET "assigneeIds" = ARRAY["assigneeId"] WHERE "assigneeId" IS NOT NULL AND ("assigneeIds" IS NULL OR cardinality("assigneeIds") = 0);
