import { beforeEach, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { TeamPage } from '../pages/team/TeamPage.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER' }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrgId: 'org' }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: vi.fn(async (url: string) => url === '/members' ? [
 { id: 'owner', role: 'OWNER', createdAt: '2026-01-01', user: { id: 'o', firstName: 'Owner', lastName: 'User', email: 'owner@example.com', avatarUrl: '/avatar.png' } },
 { id: 'member', role: 'MEMBER', createdAt: '2026-01-02', user: { id: 'm', firstName: 'Team', lastName: 'User', email: 'member@example.com' } },
] : url === '/invites' ? [{ id: 'invite', role: 'MEMBER', name: 'New Member', email: 'new@example.com', expiresAt: '2026-12-31' }] : { data: [{ id: 'p', name: 'Website project' }] }) } }));
function mount() { render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><TeamPage /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { cleanup(); mocks.role = 'OWNER'; });
it('preserves uploaded avatars, edit controls and invitation tabs for owners', async () => {
 mount();
 expect(await screen.findByText('Owner User')).toBeInTheDocument();
 expect(await screen.findByText('New Member')).toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'All Team (3)' })).toHaveAttribute('aria-pressed', 'true');
 expect(screen.getByText('Not joined yet')).toBeInTheDocument();
 expect(screen.getByRole('img', { name: 'Owner User' })).toHaveAttribute('src', '/avatar.png');
 expect(screen.getByRole('columnheader', { name: 'Joined Date' })).toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Edit team member' })).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: /Pending Invites/ }));
 expect(await screen.findByText('New Member')).toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Revoke Invitation' })).toBeInTheDocument();
});
it('hides joined dates and management actions from members and keeps search working', async () => {
 mocks.role = 'MEMBER'; mount();
 expect(await screen.findByText('Team User')).toBeInTheDocument();
 expect(screen.queryByRole('columnheader', { name: 'Joined Date' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: 'Add Team Member' })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: /Pending Invites/ })).not.toBeInTheDocument();
 expect(screen.queryByRole('button', { name: /All Team/ })).not.toBeInTheDocument();
 fireEvent.change(screen.getByRole('textbox', { name: 'Search team members' }), { target: { value: 'member@example.com' } });
 expect(screen.getByText('Team User')).toBeInTheDocument();
 expect(screen.queryByText('Owner User')).not.toBeInTheDocument();
});

it('searches both joined and pending members from All Team', async () => {
 mount();
 expect(await screen.findByText('New Member')).toBeInTheDocument();
 fireEvent.change(screen.getByRole('textbox', { name: 'Search team members' }), { target: { value: 'new@example.com' } });
 expect(screen.getByText('New Member')).toBeInTheDocument();
 expect(screen.queryByText('Owner User')).not.toBeInTheDocument();
 expect(screen.getByRole('button', { name: 'Revoke Invitation' })).toBeInTheDocument();
});

it('opens project menus outside modal clipping and preserves multi-selection in add and edit dialogs', async () => {
 mount();
 await screen.findByText('Owner User');
 fireEvent.click(screen.getByRole('button', { name: 'Add Team Member' }));
 fireEvent.click(screen.getByRole('button', { name: 'Assigned projects' }));
 const list = screen.getByRole('listbox', { name: 'Assigned projects' });
 expect(screen.getByRole('dialog').contains(list)).toBe(false);
 expect(list).toHaveStyle({ position: 'fixed' });
 fireEvent.click(await screen.findByRole('option', { name: 'Website project' }));
 expect(screen.getByRole('option', { name: 'Website project' })).toHaveAttribute('aria-selected', 'true');
 fireEvent.click(screen.getByRole('option', { name: 'No project assigned' }));
 expect(screen.getByRole('option', { name: 'Website project' })).toHaveAttribute('aria-selected', 'false');
 fireEvent.click(screen.getByRole('button', { name: 'Close modal' }));
 fireEvent.click(screen.getByRole('button', { name: 'Edit team member' }));
 fireEvent.click(screen.getByRole('button', { name: 'Edit assigned projects' }));
 const editList = screen.getByRole('listbox', { name: 'Edit assigned projects' });
 expect(screen.getByRole('dialog').contains(editList)).toBe(false);
 expect(editList).toHaveStyle({ position: 'fixed' });
});
