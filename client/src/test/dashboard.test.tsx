import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { DashboardPage } from '../pages/dashboard/DashboardPage.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), role: 'OWNER' }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrg: { id: 'workspace', name: 'Test Company' }, user: { id: 'u', firstName: 'Haseeb' } }) }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get } }));
vi.mock('../pages/dashboard/DashboardCharts.js', () => ({ default: () => <div>Dashboard charts</div> }));
const data = { currency: 'USD', totalTasks: 10, completedTasks: 4, overdueTasks: 2, activeProjects: 3, totalProjects: 5, financials: { paid: 500, outstanding: 100 }, projects: [], upcomingTasks: [], recentInvoices: [], taskStatus: [], activity: [], billing: [] };
function mount() { return render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><DashboardPage /></MemoryRouter></QueryClientProvider>); }
beforeEach(() => { cleanup(); vi.clearAllMocks(); mocks.role = 'OWNER'; mocks.get.mockResolvedValue(data); });
describe('Dashboard access and data', () => {
  it('shows owner client and team actions and live workspace statistics', async () => {
    mount();
    expect(await screen.findByText('Total paid')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Add Client/ })).toHaveAttribute('href', '/clients?action=add');
    expect(screen.getByRole('link', { name: /Add Team/ })).toHaveAttribute('href', '/team?action=add');
    expect(screen.queryByRole('link', { name: /Create invoice/ })).not.toBeInTheDocument();
    expect(screen.getByText('40% of 10 tasks completed')).toBeInTheDocument();
    expect(mocks.get).toHaveBeenCalledWith('/organizations/dashboard');
  });
  it('links each latest task to its exact task ID, even within the same project', async () => {
    mocks.get.mockResolvedValue({ ...data, upcomingTasks: [
      { id: 'task-one', projectId: 'project-one', title: 'First task', priority: 'HIGH', status: 'TODO', dueDate: null },
      { id: 'task-two', projectId: 'project-one', title: 'Second task', priority: 'LOW', status: 'DONE', dueDate: null },
    ] });
    mount();
    expect(await screen.findByRole('link', { name: /First task/ })).toHaveAttribute('href', '/tasks?projectId=project-one&taskId=task-one');
    expect(screen.getByRole('link', { name: /Second task/ })).toHaveAttribute('href', '/tasks?projectId=project-one&taskId=task-two');
  });
  it('does not expose invoice actions, billing cards or invoice sections to members', async () => {
    mocks.role = 'MEMBER'; mocks.get.mockResolvedValue({ ...data, financials: null, billing: null });
    mount();
    expect(await screen.findByText('Assigned tasks')).toBeInTheDocument();
    expect(screen.queryByText('Total paid')).not.toBeInTheDocument();
    expect(screen.queryByText('Latest invoices')).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Create invoice/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Add Client|Add Team/ })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /View my tasks/ })).toHaveAttribute('href', '/tasks');
  });
});
