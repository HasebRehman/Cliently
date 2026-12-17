import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectTeamSection } from '../components/projects/ProjectTeamSection.js';
import { Project } from '../types/project.js';
const mocks = vi.hoisted(() => ({ role: 'OWNER', get: vi.fn(), patch: vi.fn(), success: vi.fn(), error: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: { get: mocks.get, patch: mocks.patch } }));
vi.mock('../contexts/AuthContext.js', () => ({ useAuth: () => ({ currentRole: mocks.role, activeOrgId: 'org', user: { id: 'owner', firstName: 'Owner' } }) }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: mocks.success, error: mocks.error }) }));
const project = { id: 'new-project', name: 'Website', teamMembers: [] } as unknown as Project;
function show(selectedProject = project) {
 const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
 render(<QueryClientProvider client={client}><ProjectTeamSection project={selectedProject} /></QueryClientProvider>);
}
describe('Project team assignment', () => {
 const assignedProject = { ...project, teamMembers: [{ id: 'membership', role: 'MEMBER', user: { id: 'member', firstName: 'Hassan', lastName: 'Rehman', email: 'member@example.com' } }] } as unknown as Project;
 it.each([{ otherIds: ['another-project'] }, { otherIds: [] }])('removes only this project, preserving remaining assignments $otherIds', async ({ otherIds }) => {
  vi.clearAllMocks(); mocks.role = 'OWNER';
  mocks.get.mockResolvedValue([{ id: 'membership', role: 'MEMBER', projectId: project.id, projectIds: [project.id, ...otherIds], user: { id: 'member' } }]);
  mocks.patch.mockResolvedValue({}); show(assignedProject);
  fireEvent.click(screen.getByRole('button', { name: 'Remove Hassan Rehman from project' }));
  expect(mocks.patch).not.toHaveBeenCalled();
  expect(screen.getByRole('dialog')).toHaveTextContent('remain in the workspace');
  fireEvent.click(screen.getByRole('button', { name: 'Remove from Project' }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/members/membership', { projectIds: otherIds }));
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
 });
 it('hides removal controls from members', () => {
  mocks.role = 'MEMBER'; show(assignedProject);
  expect(screen.queryByRole('button', { name: /Remove .* from project/ })).not.toBeInTheDocument();
 });
 it('lets the owner assign a member while retaining other project assignments', async () => {
  mocks.role = 'OWNER';
  mocks.get.mockResolvedValue([{ id: 'membership', role: 'MEMBER', projectId: 'old-project', projectIds: ['another-project'], user: { id: 'member', firstName: 'Hassan', lastName: 'Rehman', email: 'member@example.com' } }]);
  mocks.patch.mockResolvedValue({});
  show();
  fireEvent.click(screen.getByRole('button', { name: 'Add Team Member' }));
  await screen.findByRole('button', { name: 'Team member' });
  fireEvent.click(screen.getByRole('button', { name: 'Team member' }));
  const menu = await screen.findByRole('listbox', { name: 'Team member' });
  expect(menu.parentElement).toBe(document.body);
  expect(screen.getByRole('dialog')).not.toContainElement(menu);
  expect(menu).toHaveStyle({ position: 'fixed', zIndex: 1000 });
  fireEvent.click(screen.getByRole('option', { name: /Hassan Rehman/ }));
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Assign to Project' }));
  await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/members/membership', { projectIds: ['another-project', 'old-project', 'new-project'] }));
  await waitFor(() => expect(mocks.success).toHaveBeenCalled());
 });
 it('does not offer team assignment to a member', () => {
  mocks.role = 'MEMBER';
  show();
  expect(screen.queryByRole('button', { name: 'Add Team Member' })).not.toBeInTheDocument();
 });
});
