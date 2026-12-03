import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { api, setActiveOrganizationId } from '../lib/apiClient.js';
import { tokenStore } from '../lib/tokenStore.js';
const viewer = { opener: {}, document: { title: '' }, closed: false, location: { replace: vi.fn() }, close: vi.fn() };
beforeEach(() => {
 vi.useFakeTimers(); viewer.closed = false; vi.clearAllMocks();
 tokenStore.setAccessToken('token'); setActiveOrganizationId('company');
 vi.spyOn(window, 'open').mockReturnValue(viewer as any);
 Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn(() => 'blob:invoice') });
 Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() });
 vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, blob: async () => new Blob(['%PDF'], { type: 'application/pdf' }) }));
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals(); tokenStore.clear(); setActiveOrganizationId(null); });
it('previews the authenticated PDF and cleans up when its tab closes', async () => {
 await api.viewPdf('/invoices/invoice/pdf');
 expect(fetch).toHaveBeenCalledWith('/api/v1/invoices/invoice/pdf', expect.objectContaining({ headers: { Authorization: 'Bearer token', 'X-Organization-Id': 'company' }, credentials: 'include' }));
 expect(viewer.location.replace).toHaveBeenCalledWith('blob:invoice');
 expect(viewer.opener).toBeNull();
 viewer.closed = true; vi.advanceTimersByTime(1000);
 expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:invoice');
});
it('closes the blank preview tab when PDF retrieval fails', async () => {
 vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 403, json: async () => ({ error: { message: 'Access denied' } }) } as Response);
 await expect(api.viewPdf('/invoices/invoice/pdf')).rejects.toThrow('Access denied');
 expect(viewer.close).toHaveBeenCalled();
});
it('reports blocked popups without making an unnecessary request', async () => {
 vi.mocked(window.open).mockReturnValueOnce(null);
 await expect(api.viewPdf('/invoices/invoice/pdf')).rejects.toThrow('allow popups');
 expect(fetch).not.toHaveBeenCalled();
});
