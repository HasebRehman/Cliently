import { afterEach, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { JitsiMeetingModal } from '../components/meetings/JitsiMeetingModal.js';
const mocks = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ user: { id: 'host', firstName: 'Host', lastName: 'User' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
afterEach(() => { document.querySelectorAll('script[src*="8x8.vc"]').forEach((script) => script.remove()); delete window.JitsiMeetExternalAPI; });
it('never opens the public Jitsi demo or captures media independently when configuration is missing', async () => {
 mocks.get.mockResolvedValue({ id: 'meeting', title: 'Call', status: 'live', roomName: 'room', createdById: 'host' });
 render(<JitsiMeetingModal isOpen meetingId="meeting" onClose={vi.fn()} />);
 await screen.findByText(/Video meetings are not configured/);
 expect(document.querySelector('script[src*="meet.jit.si"]')).toBeNull();
 expect(document.querySelector('iframe')).toBeNull();
});
it('initializes the signed tenant room and disposes it when closed', async () => {
 mocks.get.mockResolvedValue({ id: 'meeting', title: 'Call', status: 'live', roomName: 'room', appId: 'vpaas-app', jwt: 'signed-token', createdById: 'host' });
 const dispose = vi.fn();
 const constructor = vi.fn(function (_domain, options) {
  const frame = document.createElement('iframe'); options.parentNode.appendChild(frame);
  return { dispose, getIFrame: () => frame, addEventListener: vi.fn() };
 });
 window.JitsiMeetExternalAPI = constructor;
 const page = render(<JitsiMeetingModal isOpen meetingId="meeting" onClose={vi.fn()} />);
 await waitFor(() => expect(document.querySelector('script[src*="8x8.vc"]')).not.toBeNull());
 fireEvent.load(document.querySelector('script[src*="8x8.vc"]')!);
 expect(constructor).toHaveBeenCalledWith('8x8.vc', expect.objectContaining({ jwt: 'signed-token', roomName: 'vpaas-app/room', configOverwrite: expect.objectContaining({ prejoinConfig: { enabled: true } }) }));
 expect(document.querySelector('iframe')).toHaveAttribute('allow', expect.stringContaining('camera; microphone'));
 page.unmount();
 expect(dispose).toHaveBeenCalled();
});
