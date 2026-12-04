import { beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AcceptInvitePage } from '../pages/auth/AcceptInvitePage.js';
const mocks = vi.hoisted(() => ({ authenticated: false, refresh: vi.fn(), post: vi.fn(), get: vi.fn() }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ isAuthenticated: mocks.authenticated, refreshUserData: mocks.refresh }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get, post: mocks.post } }));
function Location() { return <div data-testid="location">{useLocation().pathname}</div>; }
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter initialEntries={['/accept-invite?token=test-invite']}><AcceptInvitePage /><Location /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.authenticated = false; mocks.get.mockResolvedValue({ email: 'person@example.com', role: 'CLIENT', organizationName: 'Inviting Company', hasAccount: false }); mocks.post.mockResolvedValue({ organizationId: 'invited-org' }); mocks.refresh.mockResolvedValue(undefined); });
it('shows the shared full-screen invitation design and independent password controls', async () => {
 mount();
 expect(await screen.findByRole('heading', { name: 'Join Inviting Company.' })).toBeInTheDocument();
 const password = screen.getByLabelText('Set Password');
 fireEvent.change(password, { target: { value: 'Example123' } });
 fireEvent.click(screen.getByRole('button', { name: 'Show set password' }));
 expect(password).toHaveAttribute('type', 'text');
 expect(screen.getByLabelText('Confirm Password')).toHaveAttribute('type', 'password');
 expect(mocks.post).not.toHaveBeenCalled();
});
it('keeps acceptance and switching to the invited organization for existing signed-in users', async () => {
 mocks.authenticated = true; mount();
 fireEvent.click(await screen.findByRole('button', { name: 'Accept & Join Organization' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/invites/accept', { token: 'test-invite' }, { skipOrgHeader: true }));
 await waitFor(() => expect(mocks.refresh).toHaveBeenCalledWith('invited-org'));
 await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/dashboard'));
});
