import { afterEach, describe, expect, it, vi } from 'vitest';
import { downloadDocument } from '../lib/utils.js';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('Project document download', () => {
  it('saves cross-origin file data through a blob URL with the original filename', async () => {
    vi.useFakeTimers();
    const blob = new Blob(['pdf data'], { type: 'application/pdf' });
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, headers: new Headers({ 'content-type': 'application/pdf' }), blob: async () => blob });
    vi.stubGlobal('fetch', fetchMock);
    const createObjectURL = vi.fn().mockReturnValue('blob:local-document');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.href).toBe('blob:local-document');
      expect(this.download).toBe('Project Document.pdf');
      expect(this.isConnected).toBe(true);
    });
    await downloadDocument('https://files.example.com/document.pdf', 'Project Document.pdf');
    expect(fetchMock).toHaveBeenCalledWith('https://files.example.com/document.pdf');
    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledOnce();
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local-document');
  });

  it.each([
    { ok: false, status: 404, type: 'application/json' },
    { ok: true, status: 200, type: 'text/html' },
  ])('rejects an error response instead of saving it ($status / $type)', async ({ ok, status, type }) => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok, status, headers: new Headers({ 'content-type': type }) }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    await expect(downloadDocument('https://files.example.com/missing.pdf', 'Document.pdf')).rejects.toThrow();
    expect(click).not.toHaveBeenCalled();
  });
});
