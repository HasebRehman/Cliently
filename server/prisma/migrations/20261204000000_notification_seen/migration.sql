ALTER TABLE "memberships" ADD COLUMN "notificationsSeenAt" TIMESTAMP(3);
CREATE INDEX "activity_logs_organizationId_createdAt_id_idx" ON "activity_logs"("organizationId", "createdAt", "id");
