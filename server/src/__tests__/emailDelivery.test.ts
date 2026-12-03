import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
vi.mock('../config/env.js', () => ({ env: {
  NODE_ENV: 'development', SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465,
  SMTP_SECURE: true, EMAIL_FROM: 'sender@example.com', APP_NAME: 'Cliently',
} }));
import { sendEmail, sendMeetingScheduledEmail } from '../lib/email.js';
describe('Email delivery', () => {
  beforeEach(() => vi.clearAllMocks());
  it('propagates SMTP failures instead of reporting successful delivery', async () => {
    mocks.sendMail.mockRejectedValueOnce(new Error('Connection refused'));
    await expect(sendEmail({ to: 'recipient@example.com', subject: 'Reset', html: '<p>Reset</p>' }))
      .rejects.toThrow('Email delivery failed');
  });
  it('waits for SMTP acceptance', async () => {
    mocks.sendMail.mockResolvedValueOnce({ accepted: ['recipient@example.com'] });
    await expect(sendEmail({ to: 'recipient@example.com', subject: 'Reset', html: '<p>Reset</p>' }))
      .resolves.toBeUndefined();
    expect(mocks.sendMail).toHaveBeenCalledOnce();
  });
  it('rejects a message when SMTP does not accept its recipient', async () => {
    mocks.sendMail.mockResolvedValueOnce({ accepted: [], rejected: ['recipient@example.com'] });
    await expect(sendEmail({ to: 'recipient@example.com', subject: 'Reset', html: '<p>Reset</p>' }))
      .rejects.toThrow('Email delivery failed');
  });

  it('never claims automatic calendar sync when no Google event was created', async () => {
    mocks.sendMail.mockResolvedValueOnce({ accepted: ['guest@example.com'] });
    await sendMeetingScheduledEmail({ to:'guest@example.com', recipientName:'Guest', hostName:'Host', title:'Call', startTime:new Date('2026-12-04T09:00:00Z'), endTime:new Date('2026-12-04T10:00:00Z'), joinUrl:'https://example.com/meetings?join=meeting', icsContent:'BEGIN:VCALENDAR', calendarSynced:false });
    const message = mocks.sendMail.mock.calls[0][0];
    expect(message.html).toContain('then click Save');
    expect(message.html).toContain('Add to Google Calendar');
    expect(message.html).not.toContain('Calendar Invitation Synced');
    expect(message.html).toContain('calendar/render?');
  });

  it.each([false, true])('always provides a prefilled Add to Google Calendar button (sync=%s)', async (calendarSynced) => {
    mocks.sendMail.mockResolvedValueOnce({ accepted: ['guest@example.com'] });
    await sendMeetingScheduledEmail({ to:'guest@example.com', recipientName:'Guest', hostName:'Host', title:'Design & review', projectName:'Website', startTime:new Date('2026-12-04T09:00:00Z'), endTime:new Date('2026-12-04T10:00:00Z'), joinUrl:'https://example.com/meetings?join=meeting', icsContent:'BEGIN:VCALENDAR', calendarSynced, calendarEventUrl:'https://calendar.google.com/existing-event' });
    const html = mocks.sendMail.mock.calls[0][0].html;
    const href = html.match(/href="(https:\/\/calendar.google.com\/calendar\/render\?[^"]+)"/)?.[1]?.replace(/&amp;/g, '&');
    expect(href).toBeDefined();
    const url = new URL(href!);
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Design & review');
    expect(url.searchParams.get('dates')).toBe('20261204T090000Z/20261204T100000Z');
    expect(url.searchParams.get('details')).toContain('https://example.com/meetings?join=meeting');
    expect(url.searchParams.get('details')).toContain('Website');
    expect(html).toContain('Add to Google Calendar');
    expect(html).not.toContain('automatically created and synced');
  });

});
