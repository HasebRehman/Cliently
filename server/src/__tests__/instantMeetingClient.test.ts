import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ project: vi.fn(), user: vi.fn(), members: vi.fn(), create: vi.fn(), attendees: vi.fn(), rooms: vi.fn(), clients: vi.fn(), list: vi.fn() }));
vi.mock('../lib/prisma.js', () => {
 const tx = { meeting: { create: mocks.create, findMany: mocks.list, updateMany: vi.fn() }, meetingAttendee: { createMany: mocks.attendees }, chatRoom: { findFirst: mocks.rooms } };
 return { prisma: { ...tx, project: { findFirst: mocks.project }, user: { findUniqueOrThrow: mocks.user }, membership: { findMany: mocks.members }, client: { findFirst: mocks.clients }, $transaction: (fn: any) => fn(tx) } };
});
vi.mock('../utils/jaasToken.js', () => ({ requireJaasConfiguration: vi.fn(), generateJaasToken: () => ({ token: 'test-token' }) }));
vi.mock('../lib/ws.js', () => ({ realtimeChat: {} }));
vi.mock('../lib/email.js', () => ({ sendMeetingScheduledEmail: vi.fn() }));
vi.mock('../lib/meetingScheduler.js', () => ({ meetingScheduler: {} }));
vi.mock('../lib/googleCalendar.js', () => ({ googleCalendarService: {} }));
import { meetingService } from '../modules/meetings/meeting.service.js';
import { createInstantMeetingBodySchema } from '../modules/meetings/meeting.schema.js';
const ctx = { organizationId: 'org', userId: 'owner', role: 'OWNER' as const };
beforeEach(() => {
 vi.clearAllMocks(); mocks.project.mockResolvedValue({ id: 'project', name: 'Website', client: { id: 'client', userId: 'client-user', email: 'client@example.com' } });
 mocks.user.mockResolvedValue({ id: 'owner', email: 'owner@example.com', firstName: 'Owner', lastName: 'User' });
 mocks.members.mockResolvedValue([]); mocks.create.mockResolvedValue({ id: 'meeting', roomName: 'room' }); mocks.list.mockResolvedValue([]);
});
it.each([false, undefined])('excludes the client and shared chat when includeClient=%s', async includeClient => {
 const result = await meetingService.createInstantMeeting(ctx, { projectId: 'project', includeClient });
 expect(mocks.attendees).toHaveBeenCalledWith({ data: [{ meetingId: 'meeting', userId: 'owner', clientId: null, email: 'owner@example.com', role: 'host' }] });
 expect(mocks.rooms).not.toHaveBeenCalled(); expect(result.chatMessage).toBeNull();
});
it('cannot add a client without email even if explicitly requested', async () => {
 mocks.project.mockResolvedValue({ id: 'project', name: 'Website', client: { id: 'client', userId: 'client-user', email: null } });
 await meetingService.createInstantMeeting(ctx, { projectId: 'project', includeClient: true });
 expect(mocks.attendees.mock.calls[0][0].data).toHaveLength(1); expect(mocks.rooms).not.toHaveBeenCalled();
});
it('validates and preserves the inclusion option', () => {
 expect(createInstantMeetingBodySchema.parse({ includeClient: false })).toEqual({ includeClient: false });
 expect(createInstantMeetingBodySchema.safeParse({ includeClient: 'false' }).success).toBe(false);
});
it('does not expose unrelated meetings when a client has no linked client record', async () => {
 mocks.clients.mockResolvedValue(null);
 await meetingService.listMeetings({ ...ctx, userId: 'client-user', role: 'CLIENT' });
 expect(mocks.list).toHaveBeenCalledWith(expect.objectContaining({ where: { companyId: 'org', OR: [{ createdById: 'client-user' }, { attendees: { some: { OR: [{ userId: 'client-user' }] } } }] } }));
});
