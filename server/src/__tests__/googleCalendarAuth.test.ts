import { it, expect, vi } from 'vitest';
const mocks=vi.hoisted(()=>({insert:vi.fn(), get:vi.fn(), clearUser:vi.fn(), clearOrg:vi.fn()}));
vi.mock('googleapis',()=>({google:{auth:{OAuth2: class {setCredentials(){} on(){} }}, calendar:()=>({events:{insert:mocks.insert,get:mocks.get}})}}));
vi.mock('../lib/prisma.js',()=>({prisma:{organization:{findUnique:vi.fn().mockResolvedValue({googleAccessToken:'old-access',googleRefreshToken:'old-refresh'}),updateMany:mocks.clearOrg},user:{updateMany:mocks.clearUser}}}));
import { googleCalendarService } from '../lib/googleCalendar.js';
it('invalidates expired authorization and reports reconnection instead of silently skipping',async()=>{
 mocks.insert.mockRejectedValue({message:'invalid_grant',response:{data:{error:'invalid_grant'}}});
 await expect(googleCalendarService.createCalendarEvent({userId:'host',organizationId:'org',meetingId:'meeting',title:'Call',startTime:new Date(),endTime:new Date(),meetingUrl:'https://example.com/meetings?join=meeting',attendees:[]})).rejects.toMatchObject({code:'CALENDAR_REAUTH_REQUIRED'});
 expect(mocks.clearUser).toHaveBeenCalledWith(expect.objectContaining({where:{id:'host',googleRefreshToken:'old-refresh'}}));
 expect(mocks.clearOrg).toHaveBeenCalledWith(expect.objectContaining({where:{id:'org',googleRefreshToken:'old-refresh'}}));
});
it('creates native invitations containing the Jitsi link rather than a Google Meet room',async()=>{
 mocks.insert.mockResolvedValue({data:{id:'event',htmlLink:'https://calendar.google.com/event'}});
 await googleCalendarService.createCalendarEvent({userId:'host',organizationId:'org',meetingId:'meeting',title:'Call',startTime:new Date(),endTime:new Date(),meetingUrl:'https://example.com/meetings?join=meeting',attendees:[{email:'guest@example.com'}]});
 const request=mocks.insert.mock.calls.at(-1)![0];
 expect(request.sendUpdates).toBe('all');
 expect(request.requestBody.location).toContain('/meetings?join=meeting');
 expect(request.requestBody.conferenceData).toBeUndefined();
});
