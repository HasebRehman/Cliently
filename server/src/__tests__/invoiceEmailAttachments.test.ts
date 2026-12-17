import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ sendMail: vi.fn(), fetch: vi.fn(), env: { NODE_ENV: 'development', SMTP_HOST: 'smtp.example.com', SMTP_PORT: 465, SMTP_SECURE: true, EMAIL_FROM: 'sender@example.com', APP_NAME: 'Cliently', BREVO_API_KEY: '', RESEND_API_KEY: '' } }));
vi.mock('nodemailer', () => ({ default: { createTransport: () => ({ sendMail: mocks.sendMail }) } }));
vi.mock('../config/env.js', () => ({ env: mocks.env }));
import { sendEmail, sendInvoiceEmail } from '../lib/email.js';
const pdf = Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0xff, 0x00, 0x80]);
const invoice = { to: 'client@example.com', clientName: 'Client', orgName: 'Company', invoiceNumber: 'INV-0007', total: 200, currency: 'USD', dueDate: '2026-12-20', pdfBuffer: pdf };
beforeEach(() => { vi.clearAllMocks(); mocks.env.BREVO_API_KEY = ''; mocks.env.RESEND_API_KEY = ''; vi.stubGlobal('fetch', mocks.fetch); mocks.fetch.mockResolvedValue({ ok: true }); mocks.sendMail.mockResolvedValue({ accepted: [invoice.to] }); });
afterEach(() => vi.unstubAllGlobals());
describe('Invoice PDF email attachments', () => {
 it.each(['brevo', 'resend'])('includes the intact PDF with its filename through %s', async provider => {
  if (provider === 'brevo') mocks.env.BREVO_API_KEY = 'test-brevo'; else mocks.env.RESEND_API_KEY = 'test-resend';
  await sendInvoiceEmail(invoice);
  const [url, config] = mocks.fetch.mock.calls[0]; const body = JSON.parse(config.body);
  expect(url).toBe(provider === 'brevo' ? 'https://api.brevo.com/v3/smtp/email' : 'https://api.resend.com/emails');
  const attachment = provider === 'brevo' ? body.attachment[0] : body.attachments[0];
  expect(provider === 'brevo' ? attachment.name : attachment.filename).toBe('Invoice-INV-0007.pdf');
  expect(Buffer.from(attachment.content, 'base64')).toEqual(pdf);
  if (provider === 'resend') expect(attachment.content_type).toBe('application/pdf');
  expect(mocks.sendMail).not.toHaveBeenCalled();
 });
 it('keeps the attachment when falling back from Brevo to Resend', async () => {
  mocks.env.BREVO_API_KEY = 'test-brevo'; mocks.env.RESEND_API_KEY = 'test-resend';
  mocks.fetch.mockResolvedValueOnce({ ok: false, status: 500, text: async () => 'Provider unavailable' });
  await sendInvoiceEmail(invoice);
  expect(mocks.fetch).toHaveBeenCalledTimes(2);
  const body = JSON.parse(mocks.fetch.mock.calls[1][1].body);
  expect(Buffer.from(body.attachments[0].content, 'base64')).toEqual(pdf);
 });
 it('continues attaching PDFs through SMTP', async () => {
  await sendInvoiceEmail(invoice);
  expect(mocks.sendMail).toHaveBeenCalledWith(expect.objectContaining({ attachments: [{ filename: 'Invoice-INV-0007.pdf', content: pdf, contentType: 'application/pdf' }] }));
 });
 it('does not add an empty attachment field to ordinary email', async () => {
  mocks.env.BREVO_API_KEY = 'test-brevo';
  await sendEmail({ to: invoice.to, subject: 'Welcome', html: '<p>Welcome</p>' });
  expect(JSON.parse(mocks.fetch.mock.calls[0][1].body)).not.toHaveProperty('attachment');
 });
});
