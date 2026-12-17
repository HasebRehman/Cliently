import { afterEach, expect, it, vi } from 'vitest';
import { installChunkRecovery } from '../lib/chunkRecovery.js';
let dispose: (() => void) | undefined;
afterEach(() => { dispose?.(); sessionStorage.clear(); vi.restoreAllMocks(); });
it('reloads once after a stale chunk fails and prevents a reload loop across page loads', () => {
 const reload = vi.fn(); dispose = installChunkRecovery(reload);
 const first = new Event('vite:preloadError', { cancelable: true }); window.dispatchEvent(first);
 expect(first.defaultPrevented).toBe(true); expect(reload).toHaveBeenCalledOnce();
 dispose(); dispose = installChunkRecovery(reload);
 const second = new Event('vite:preloadError', { cancelable: true }); window.dispatchEvent(second);
 expect(second.defaultPrevented).toBe(false); expect(reload).toHaveBeenCalledOnce();
});
it('does not suppress the page error if storage is blocked', () => {
 vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('Blocked'); });
 const reload = vi.fn(); dispose = installChunkRecovery(reload);
 const event = new Event('vite:preloadError', { cancelable: true }); window.dispatchEvent(event);
 expect(event.defaultPrevented).toBe(false); expect(reload).not.toHaveBeenCalled();
});
it('does not reload while offline', () => {
 vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
 const reload = vi.fn(); dispose = installChunkRecovery(reload);
 window.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
 expect(reload).not.toHaveBeenCalled();
});
