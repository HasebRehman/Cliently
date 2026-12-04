import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NotificationBell } from '../components/notifications/NotificationBell.js';
import { NotificationsPage } from '../pages/notifications/NotificationsPage.js';
const mocks = vi.hoisted(() => ({ org: 'org-a', seen: false, get: vi.fn(), post: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ user: { id: 'user' }, activeOrgId: mocks.org, currentRole: 'OWNER' }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get, post: mocks.post } }));
const through = '2026-12-04T12:00:00.000Z';
function feed(page: number, limit: number) {
 return { items: Array.from({ length: Math.min(limit, 25 - (page - 1) * limit) }, (_, offset) => { const id = (page - 1) * limit + offset + 1; return { id: String(id), title: `Update ${id}`, description: 'Alex updated a project.', category: 'PROJECT', href: `/projects/${id}`, createdAt: '2026-12-04T10:00:00.000Z', isUnseen: !mocks.seen }; }), unseenCount: mocks.seen ? 0 : 12, seenThrough: through, pagination: { page, limit, total: 25, totalPages: Math.ceil(25 / limit) } };
}
function mount(element: React.ReactNode) {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
 return render(<QueryClientProvider client={client}><MemoryRouter>{element}</MemoryRouter></QueryClientProvider>);
}
beforeEach(() => {
 cleanup(); vi.clearAllMocks(); mocks.org = 'org-a'; mocks.seen = false;
 mocks.get.mockImplementation(async (url: string) => { const parsed = new URL(url, 'http://test.invalid'); return feed(Number(parsed.searchParams.get('page')), Number(parsed.searchParams.get('limit'))); });
 mocks.post.mockImplementation(async () => { mocks.seen = true; return { seenThrough: through }; });
});
it('caps the unseen badge at 9+, shows the latest ten and marks them seen only when opened', async () => {
 mount(<NotificationBell />);
 const bell = await screen.findByRole('button', { name: 'Notifications, 12 unseen' });
 expect(screen.getByText('9+')).toBeInTheDocument();
 expect(mocks.post).not.toHaveBeenCalled();
 fireEvent.click(bell);
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/notifications/seen', { through }, { skipOrgHeader: true, headers: { 'X-Organization-Id': 'org-a' } }));
 expect(await screen.findByText('Update 10')).toBeInTheDocument();
 expect(screen.queryByText('Update 11')).not.toBeInTheDocument();
 expect(screen.getByRole('link', { name: /View all notifications/ })).toHaveAttribute('href', '/notifications');
 await waitFor(() => expect(screen.queryByText('9+')).not.toBeInTheDocument());
 fireEvent.keyDown(document, { key: 'Escape' });
 expect(screen.queryByRole('region', { name: 'Latest notifications' })).not.toBeInTheDocument();
});
it('shows all notifications with pagination and marks the page seen', async () => {
 mount(<NotificationsPage />);
 expect(await screen.findByText('Update 20')).toBeInTheDocument();
 await waitFor(() => expect(mocks.post).toHaveBeenCalled());
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 expect(await screen.findByText('Update 25')).toBeInTheDocument();
 expect(mocks.get).toHaveBeenCalledWith('/notifications?page=2&limit=20', expect.anything());
});
it('keeps the badge unseen if a seen update fails', async () => {
 mocks.post.mockRejectedValue(new Error('offline'));
 mount(<NotificationBell />);
 fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 12 unseen' }));
 expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't update seen status");
 expect(screen.getByText('9+')).toBeInTheDocument();
});

it('does not clear the new workspace badge when an older workspace seen request finishes', async () => {
 let finish: (value: unknown) => void = () => {};
 mocks.post.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
 const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
 const element = () => <QueryClientProvider client={client}><MemoryRouter><NotificationBell /></MemoryRouter></QueryClientProvider>;
 const view = render(element());
 fireEvent.click(await screen.findByRole('button', { name: 'Notifications, 12 unseen' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalled());
 mocks.org = 'org-b'; view.rerender(element());
 await screen.findByRole('button', { name: 'Notifications, 12 unseen' });
 await act(async () => { finish({ seenThrough: through }); });
 await waitFor(() => expect((client.getQueryData(['notifications', 'user', 'org-a', 'OWNER', 1, 10]) as any)?.unseenCount).toBe(0));
 expect((client.getQueryData(['notifications', 'user', 'org-b', 'OWNER', 1, 10]) as any)?.unseenCount).toBe(12);
 expect(mocks.get.mock.calls.filter(call => call[1]?.headers?.['X-Organization-Id'] === 'org-b')).toHaveLength(1);
});
