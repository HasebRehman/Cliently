import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { CreateTaskModal } from '../components/tasks/CreateTaskModal.js';
const mocks = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('../lib/apiClient.js', () => ({ api: mocks }));
vi.mock('../contexts/ToastContext.js', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
beforeEach(() => {
 vi.clearAllMocks();
 mocks.get.mockImplementation(async (url: string) => url === '/projects' ? [{ id: 'project', name: 'Website' }] : ['one', 'two'].map((id, index) => ({ id: `membership-${id}`, userId: id, role: 'MEMBER', projectId: 'project', user: { id, firstName: index ? 'Second' : 'First', lastName: 'Person', email: `${id}@example.com` } })));
 mocks.post.mockResolvedValue({});
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function mount() { return render(<CreateTaskModal isOpen onClose={vi.fn()} onTaskCreated={vi.fn()} initialProjectId="project" />); }
function menu(kind: string) { return document.querySelector(`[data-task-dropdown="${kind}"]`) as HTMLElement; }
it('opens all menus outside the scrolling modal and preserves selected values and multiple assignees', async () => {
 mount(); await screen.findByRole('button', { name: 'Website' });
 fireEvent.click(screen.getByRole('button', { name: 'Website' }));
 expect(menu('project').parentElement).toBe(document.body);
 expect(screen.getByRole('dialog')).not.toContainElement(menu('project'));
 fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
 expect(menu('priority').parentElement).toBe(document.body);
 fireEvent.mouseDown(screen.getByRole('button', { name: 'High' }));
 fireEvent.click(screen.getByRole('button', { name: 'High' }));
 fireEvent.click(screen.getByRole('button', { name: 'To Do' }));
 expect(menu('status').parentElement).toBe(document.body);
 fireEvent.click(screen.getByRole('button', { name: 'In Progress' }));
 fireEvent.click(screen.getByRole('button', { name: /Unassigned/ }));
 expect(menu('assignee').parentElement).toBe(document.body);
 fireEvent.mouseDown(screen.getByText('First Person'));
 fireEvent.click(screen.getByText('First Person'));
 fireEvent.click(screen.getByText('Second Person'));
 expect(screen.getByText('2 members selected')).toBeInTheDocument();
 fireEvent.click(screen.getByRole('button', { name: 'Done' }));
 fireEvent.change(screen.getByPlaceholderText(/Design responsive/), { target: { value: 'Test deliverable' } });
 fireEvent.click(screen.getByRole('button', { name: 'Create Task' }));
 await waitFor(() => expect(mocks.post).toHaveBeenCalledWith('/tasks', expect.objectContaining({ priority: 'HIGH', status: 'IN_PROGRESS', assigneeIds: ['one', 'two'] })));
});
it('opens upward near the viewport edge and dismisses on Escape', async () => {
 vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ top: 650, bottom: 700, left: 100, right: 350, width: 250, height: 50, x: 100, y: 650, toJSON() {} });
 mount(); await screen.findByRole('button', { name: 'Medium' });
 fireEvent.click(screen.getByRole('button', { name: 'Medium' }));
 expect(menu('priority')).toHaveStyle({ position: 'fixed', width: '250px' });
 expect(parseFloat(menu('priority').style.top)).toBeLessThan(650);
 fireEvent.keyDown(window, { key: 'Escape' });
 expect(menu('priority')).toBeNull();
 expect(screen.getByRole('dialog')).toBeInTheDocument();
});
