import { Prisma } from '@prisma/client';

/** Clear active participation while preserving project records and other assignees. */
export async function clearProjectParticipation(tx: Prisma.TransactionClient, organizationId: string, userId: string, projectIds: string[]) {
  if (!projectIds.length) return [];
  // Atomic array removal preserves concurrent changes to other task assignees.
  await tx.$executeRaw`
    UPDATE tasks SET
      "assigneeIds" = array_remove("assigneeIds", ${userId}),
      "assigneeId" = CASE WHEN "assigneeId" = ${userId}
        THEN (array_remove("assigneeIds", ${userId}))[1] ELSE "assigneeId" END,
      "updatedAt" = NOW()
    WHERE "organizationId" = ${organizationId} AND "projectId" IN (${Prisma.join(projectIds)})
      AND ("assigneeId" = ${userId} OR ${userId} = ANY("assigneeIds"))`;
  await tx.meetingAttendee.deleteMany({ where: { userId, meeting: { companyId: organizationId, projectId: { in: projectIds } } } });
  const rooms = await tx.chatRoom.findMany({ where: { organizationId, projectId: { in: projectIds } }, select: { id: true } });
  await tx.chatParticipant.deleteMany({ where: { userId, room: { organizationId, projectId: { in: projectIds } } } });
  return rooms.map(room => room.id);
}
