import { it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { ClientDashboard } from '../pages/dashboard/ClientDashboard.js';
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ user: { id: 'client', firstName: 'Client' }, activeOrg: { id: 'org', name: 'Test Company' } }) }));
vi.mock('../pages/dashboard/ClientProjectChart.js', () => ({ default: () => <div>Project chart</div> }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: vi.fn().mockResolvedValue({ currency: 'USD', totalProjects: 1, activeProjects: 1, completedProjects: 0, outstanding: 75, paid: 25, pendingReviews: 1, upcomingMeetingCount: 0, meetings: [], projects: [], projectStatus: [], reviews: [{ id: 'review', projectId: 'project', title: 'Review design', projectName: 'Website' }], invoices: [] }) } }));
it('shows client summaries and review links without owner-only controls', async () => {
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter><ClientDashboard /></MemoryRouter></QueryClientProvider>);
  expect(await screen.findByText('$75.00')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Review design/ })).toHaveAttribute('href', '/projects/project');
  expect(screen.getByRole('link', { name: /Message the team/ })).toHaveAttribute('href', '/chat');
  expect(screen.queryByRole('link', { name: /Add Client|Add Team|Create invoice/ })).not.toBeInTheDocument();
});
