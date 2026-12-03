import { beforeEach, describe, it, expect, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ meeting: vi.fn(), update: vi.fn(), status: vi.fn(), create: vi.fn() }));
vi.mock('../lib/prisma.js', () => ({ prisma: { meeting: { findFirst: mocks.meeting, update: mocks.update } } }));
vi.mock('../lib/googleCalendar.js', () => ({ googleCalendarService: { getStatus: mocks.status, createCalendarEvent: mocks.create } }));
vi.mock('../lib/ws.js', () => ({ realtimeChat: {} }));
vi.mock('../lib/meetingScheduler.js', () => ({ meetingScheduler: {} }));
vi.mock('../lib/email.js', () => ({ sendMeetingScheduledEmail: vi.fn() }));
import { meetingService } from '../modules/meetings/meeting.service.js';
const ctx = { organizationId: 'org', userId: 'host', role: 'OWNER' } as any;
describe('Jitsi meeting calendar sync', () => {
 beforeEach(() => {
  vi.clearAllMocks(); mocks.meeting.mockResolvedValue({ id: 'meeting', title: 'Review', createdById: 'host', startTime: new Date(), endTime: new Date(Date.now()+3600000), attendees: [{email:'guest@example.com'}] });
  mocks.status.mockResolvedValue({isConnected:true}); mocks.create.mockResolvedValue({googleEventId:'google-event'});
 });
 it('creates the calendar event with Jitsi join link and attendees and saves the event ID', async () => {
  await expect(meetingService.syncMeetingCalendar(ctx,'meeting')).resolves.toMatchObject({calendarSynced:true});
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ meetingUrl: expect.stringContaining('/meetings?join=meeting'), attendees:[{email:'guest@example.com'}] }));
  expect(mocks.update).toHaveBeenCalledWith({where:{id:'meeting'},data:{googleEventId:'google-event'}});
 });
 it('does not duplicate events already synced', async () => {
  mocks.meeting.mockResolvedValue({id:'meeting',createdById:'host',googleEventId:'existing'});
  await expect(meetingService.syncMeetingCalendar(ctx,'meeting')).resolves.toMatchObject({googleEventId:'existing'});
  expect(mocks.create).not.toHaveBeenCalled();
 });
 it('reports the missing connection instead of claiming the calendar was updated', async () => {
  mocks.status.mockResolvedValue({isConnected:false});
  await expect(meetingService.syncMeetingCalendar(ctx,'meeting')).rejects.toMatchObject({code:'CALENDAR_NOT_CONNECTED'});
  expect(mocks.create).not.toHaveBeenCalled();
 });
 it('rejects other members syncing a meeting they do not host', async () => {
  await expect(meetingService.syncMeetingCalendar({...ctx,userId:'other',role:'MEMBER'},'meeting')).rejects.toMatchObject({statusCode:403});
  expect(mocks.create).not.toHaveBeenCalled();
 });
});
