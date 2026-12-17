import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { StartInstantMeetingModal } from '../components/meetings/StartInstantMeetingModal.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
beforeEach(() => { vi.clearAllMocks(); mocks.post.mockResolvedValue({ meeting: { id: 'meeting' } }); });
it.each([false, true])('sends the selected client inclusion choice (%s)', async includeClient => {
 mocks.get.mockResolvedValue({ data: [{ id: 'project', name: 'Website', client: { name: 'Client', email: 'client@example.com' } }] });
 render(<StartInstantMeetingModal isOpen onClose={() => {}} onMeetingStarted={() => {}} />);
 const option = await screen.findByRole('checkbox', { name: /Include client in this meeting/ }); expect(option).not.toBeChecked();
 if (includeClient) fireEvent.click(option);
 fireEvent.click(screen.getByRole('button', { name: /Start Meeting/ }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/meetings/instant', expect.objectContaining({ projectId: 'project', includeClient })));
});
it.each([null, '', '   '])('hides client inclusion without an email (%s)', async email => {
 mocks.get.mockResolvedValue({ data: [{ id: 'project', name: 'Website', client: { name: 'Client', email } }] });
 render(<StartInstantMeetingModal isOpen onClose={() => {}} onMeetingStarted={() => {}} />);
 await screen.findByRole('button', { name: 'Website' });
 expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: /Start Meeting/ }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/meetings/instant', expect.objectContaining({ includeClient: false })));
});

it('resets client inclusion when switching projects', async () => {
 mocks.get.mockResolvedValue({ data: [
  { id: 'first', name: 'Website', client: { name: 'First', email: 'first@example.com' } },
  { id: 'second', name: 'Application', client: { name: 'Second', email: 'second@example.com' } },
 ] });
 render(<StartInstantMeetingModal isOpen onClose={() => {}} onMeetingStarted={() => {}} />);
 fireEvent.click(await screen.findByRole('checkbox', { name: /Include client in this meeting/ }));
 fireEvent.click(screen.getByRole('button', { name: 'Website' }));
 fireEvent.click(screen.getByRole('button', { name: 'Application' }));
 expect(screen.getByRole('checkbox', { name: /Include client in this meeting/ })).not.toBeChecked();
});
