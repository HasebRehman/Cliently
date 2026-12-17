import { beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SettingsPage } from '../pages/settings/SettingsPage.js';
const mocks = vi.hoisted(() => ({ user: { firstName: 'Haseeb', lastName: 'Rehman', email: 'user@example.com' }, patch: vi.fn(), logout: vi.fn(), updateUser: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: { patch: mocks.patch } }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ user: mocks.user, updateUser: mocks.updateUser, logout: mocks.logout }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));
function mount() { render(<QueryClientProvider client={new QueryClient()}><MemoryRouter initialEntries={['/settings']}><Routes><Route path="/settings" element={<SettingsPage />} /><Route path="/login" element={<p>Login page</p>} /></Routes></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { vi.clearAllMocks(); mocks.logout.mockResolvedValue(undefined); });
it('shows only the account tabs and saves the inline profile', async () => {
 mocks.patch.mockResolvedValue({ firstName: 'New', lastName: 'Rehman' }); mount();
 expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Profile Settings', 'Change Password', 'Sign Out']);
 expect(screen.queryByText('Organization Name')).not.toBeInTheDocument();
 expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
 fireEvent.change(screen.getByLabelText(/First Name/), { target: { value: 'New' } });
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/auth/profile', { firstName: 'New', lastName: 'Rehman' }));
 expect(screen.getByRole('tabpanel')).toBeInTheDocument();
});
it('changes the password from its tab', async () => {
 mocks.patch.mockResolvedValue({}); mount();
 fireEvent.click(screen.getByRole('tab', { name: 'Change Password' }));
 fireEvent.change(screen.getByLabelText(/^Current Password/), { target: { value: 'OldPassword1' } });
 fireEvent.change(screen.getByLabelText(/^New Password/), { target: { value: 'NewPassword2' } });
 fireEvent.change(screen.getByLabelText(/^Confirm New Password/), { target: { value: 'NewPassword2' } });
 fireEvent.click(screen.getByRole('button', { name: 'Update Password' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/auth/change-password', { currentPassword: 'OldPassword1', newPassword: 'NewPassword2' }));
});
it('signs out only after the sign out button is pressed', async () => {
 mount(); fireEvent.click(screen.getByRole('tab', { name: 'Sign Out' }));
 expect(mocks.logout).not.toHaveBeenCalled();
 fireEvent.click(screen.getByRole('button', { name: 'Sign Out' }));
 expect(await screen.findByText('Login page')).toBeInTheDocument(); expect(mocks.logout).toHaveBeenCalledOnce();
});
