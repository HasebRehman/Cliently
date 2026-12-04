import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { LoginPage } from '../pages/auth/LoginPage.js';
const mocks = vi.hoisted(() => ({ status: 'ARCHIVED', post: vi.fn(), login: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: { post: mocks.post } }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ login: mocks.login }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn() }) }));
function mount() { render(<MemoryRouter><LoginPage /></MemoryRouter>); }
beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); mocks.status = 'ARCHIVED'; mocks.post.mockImplementation(async () => ({ status: mocks.status })); mocks.login.mockResolvedValue(undefined); });
afterEach(() => { cleanup(); localStorage.clear(); });
it('restores the notice after reopening and turns green when reactivated', async () => {
 localStorage.setItem('cliently:access-notice','status-only-token'); mount();
 expect(await screen.findByRole('status')).toHaveTextContent('archived');
 cleanup(); mount(); expect(await screen.findByRole('status')).toHaveTextContent('archived');
 mocks.status = 'ACTIVE'; fireEvent.focus(window);
 await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Your access has been restored'));
 expect(screen.getByRole('status')).toHaveClass('bg-emerald-50');
});
it('clears the saved notice after successful login so normal logins do not show it', async () => {
 localStorage.setItem('cliently:access-notice','status-only-token'); mocks.status = 'ACTIVE'; mount();
 await screen.findByRole('status');
 fireEvent.change(screen.getByLabelText(/Email Address/), { target: { value: 'person@example.com' } });
 fireEvent.change(screen.getByLabelText(/^Password/), { target: { value: 'Example123' } });
 fireEvent.click(screen.getByRole('button', { name: 'Sign In' }));
 await waitFor(() => expect(localStorage.getItem('cliently:access-notice')).toBeNull());
 cleanup(); mocks.post.mockClear(); mount();
 expect(screen.queryByRole('status')).not.toBeInTheDocument(); expect(mocks.post).not.toHaveBeenCalled();
});
