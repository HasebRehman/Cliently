import { expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ProjectFormModal } from '../pages/projects/ProjectFormModal.js';
import { Project } from '../types/project.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
it.each([false, true])('preserves milestone dropdown behavior with approved=%s', async approved => {
 const project = { id: 'project', name: 'Website', clientId: 'client', status: 'ACTIVE', billingType: 'MILESTONE_BASED', deadline: '2026-12-31', milestones: [{ id: 'milestone', title: 'Discovery', budget: 200, deadline: '2026-12-20', status: approved ? 'COMPLETED' : 'PENDING', approvalStatus: approved ? 'APPROVED' : 'PENDING' }] } as unknown as Project;
 mocks.get.mockImplementation(async (path: string) => path.startsWith('/clients') ? { data: [{ id: 'client', name: 'Client' }] } : project);
 mocks.patch.mockResolvedValue(project);
 render(<QueryClientProvider client={new QueryClient()}><ProjectFormModal isOpen onClose={() => {}} onSuccess={() => {}} projectToEdit={project} /></QueryClientProvider>);
 fireEvent.click(screen.getByRole('button', { name: 'Next' }));
 const trigger = await screen.findByRole('button', { name: 'Milestone 1 status' });
 expect(document.querySelector('select')).toBeNull();
 if (approved) {
  expect(trigger).toBeDisabled();
  expect(trigger).toHaveTextContent('Completed');
  return;
 }
 fireEvent.click(trigger);
 const list = screen.getByRole('listbox', { name: 'Milestone 1 status' });
 expect(list.parentElement).toBe(document.body);
 expect(list).toHaveStyle({ position: 'fixed' });
 fireEvent.click(screen.getByRole('option', { name: 'In Progress' }));
 expect(trigger).toHaveTextContent('In Progress');
 fireEvent.click(screen.getByRole('button', { name: 'Save Changes' }));
 await waitFor(() => expect(mocks.patch).toHaveBeenCalledWith('/projects/project', expect.objectContaining({ milestones: [expect.objectContaining({ id: 'milestone', status: 'IN_PROGRESS' })] })));
});
