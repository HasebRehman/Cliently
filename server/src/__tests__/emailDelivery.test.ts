import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ sendMail: vi.fn() }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
vi.mock('../config/env.js', () => ({ env: {
  NODE_ENV: 'development', SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465,
  SMTP_SECURE: true, EMAIL_FROM: 'sender@example.com', APP_NAME: 'Cliently',
} }));
import { sendEmail } from '../lib/email.js';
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

});
