-- Align authentication and team records with the current Prisma schema.
-- IF NOT EXISTS also supports development databases previously synced with db push.
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "googleAccessToken" TEXT,
  ADD COLUMN IF NOT EXISTS "googleRefreshToken" TEXT,
  ADD COLUMN IF NOT EXISTS "googleTokenExpiry" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "googleEmail" TEXT;

ALTER TABLE "organizations"
  ADD COLUMN IF NOT EXISTS "googleAccessToken" TEXT,
  ADD COLUMN IF NOT EXISTS "googleRefreshToken" TEXT,
  ADD COLUMN IF NOT EXISTS "googleTokenExpiry" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "googleEmail" TEXT;

ALTER TABLE "memberships"
  ADD COLUMN IF NOT EXISTS "projectId" TEXT REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS "projectIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "invites"
  ADD COLUMN IF NOT EXISTS "name" TEXT,
  ADD COLUMN IF NOT EXISTS "phone" TEXT,
  ADD COLUMN IF NOT EXISTS "projectId" TEXT REFERENCES "projects"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  ADD COLUMN IF NOT EXISTS "projectIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "memberships_projectId_idx" ON "memberships"("projectId");
CREATE INDEX IF NOT EXISTS "invites_projectId_idx" ON "invites"("projectId");
