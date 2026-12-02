import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from '../contexts/AuthContext.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), setOrg: vi.fn(), clear: vi.fn(), refresh: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get, post: mocks.post }, setActiveOrganizationId: mocks.setOrg, setOnUnauthorizedCallback: vi.fn(), refreshAccessTokenSingleFlight: mocks.refresh }));
vi.mock('../lib/queryClient.js', () => ({ clearQueryCache: mocks.clear }));
vi.mock('../lib/tokenStore.js', () => ({ tokenStore: { hasAccessToken: () => false, setAccessToken: vi.fn(), clear: vi.fn(), refresh: vi.fn() } }));
const orgs = [{ id: 'hassan', name: "Hassan's Company", role: 'OWNER' }, { id: 'haseeb', name: "Haseeb's Company", role: 'MEMBER' }];
let auth: ReturnType<typeof useAuth>;
function Probe() { auth = useAuth(); return null; }
describe('Invitation workspace selection', () => {
  beforeEach(() => { vi.clearAllMocks(); sessionStorage.clear(); mocks.refresh.mockResolvedValue(null); mocks.get.mockResolvedValue({ user: { id: 'user' }, organizations: orgs }); });
  it('opens the invited company instead of retaining the existing company and clears old data', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    act(() => auth.switchOrganization('hassan'));
    mocks.clear.mockClear();
    await act(async () => { await auth.refreshUserData('haseeb'); });
    expect(auth.activeOrgId).toBe('haseeb');
    expect(auth.currentRole).toBe('MEMBER');
    expect(mocks.setOrg).toHaveBeenLastCalledWith('haseeb');
    expect(mocks.clear).toHaveBeenCalledOnce();
  });
  it('does not select a company that is absent from verified memberships', async () => {
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    await act(async () => { await expect(auth.refreshUserData('unknown')).rejects.toThrow('workspace is not available'); });
    expect(mocks.setOrg).not.toHaveBeenCalledWith('unknown');
  });
  it('selects the accepted company when a newly invited user signs in', async () => {
    mocks.post.mockResolvedValue({ accessToken: 'token', user: { id: 'user' }, organizations: orgs });
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    await act(async () => { await auth.login('user@example.com', 'password', 'haseeb'); });
    expect(auth.activeOrgId).toBe('haseeb');
    expect(mocks.setOrg).toHaveBeenLastCalledWith('haseeb');
  });
  it('restores the invited workspace after a page refresh', async () => {
    const page = render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    await act(async () => { await auth.refreshUserData('haseeb'); });
    page.unmount();
    mocks.refresh.mockResolvedValue('token');
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(auth.activeOrgId).toBe('haseeb');
    expect(auth.currentRole).toBe('MEMBER');
    expect(mocks.setOrg).toHaveBeenLastCalledWith('haseeb');
  });
  it('falls back when access to the saved workspace has been removed', async () => {
    sessionStorage.setItem('cliently:active-org:user', 'removed');
    mocks.refresh.mockResolvedValue('token');
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(auth.activeOrgId).toBe('hassan');
  });
  it('does not reuse a different user workspace preference', async () => {
    sessionStorage.setItem('cliently:active-org:someone-else', 'haseeb');
    mocks.refresh.mockResolvedValue('token');
    render(<AuthProvider><Probe /></AuthProvider>);
    await waitFor(() => expect(auth.isLoading).toBe(false));
    expect(auth.activeOrgId).toBe('hassan');
  });

});
