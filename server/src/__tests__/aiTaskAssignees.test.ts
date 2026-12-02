import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ users: vi.fn(), project: vi.fn(), members: vi.fn(), create: vi.fn(), transaction: vi.fn(), broadcast: vi.fn() }));
vi.mock('../lib/prisma.js', () => ({ prisma: { user: { findMany: mocks.users }, project: { findFirst: mocks.project }, membership: { findMany: mocks.members }, task: { create: mocks.create }, $transaction: mocks.transaction } }));
vi.mock('../lib/ws.js', () => ({ realtimeChat: { broadcastToOrganization: mocks.broadcast } }));
vi.mock('../modules/tasks/task.ai.service.js', () => ({ taskAiService: {} }));
import { taskService } from '../modules/tasks/task.service.js';
import { singleAiTaskItemSchema } from '../modules/tasks/task.schema.js';
const ctx = { organizationId: 'org', userId: 'owner', role: 'OWNER' } as any;
describe('AI approval assignees', () => {
 beforeEach(() => {
  vi.clearAllMocks(); mocks.project.mockResolvedValue({ id: 'project', name: 'Project' });
  mocks.members.mockResolvedValue([{ userId: 'one' }, { userId: 'two' }]);
  mocks.users.mockResolvedValue([{ id: 'one', firstName: 'First' }, { id: 'two', firstName: 'Second' }]);
  mocks.create.mockImplementation(async ({ data }) => ({ id: 'task', ...data }));
  mocks.transaction.mockImplementation((queries) => Promise.all(queries));
 });
 it('saves all unique assignees and a compatible primary assignee', async () => {
  const result = await taskService.approveAiTasks(ctx, { projectId: 'project', tasks: [{ title: 'Task', priority: 'MEDIUM', assigneeIds: ['one', 'two', 'one'] }] });
  expect(result.data[0].assignees.map((user: any) => user.id)).toEqual(['one', 'two']);
  expect(mocks.broadcast).toHaveBeenCalledWith('org', expect.objectContaining({ tasks: result.data }));
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ assigneeId: 'one', assigneeIds: ['one', 'two'] }) }));
  expect(mocks.members).toHaveBeenCalledWith(expect.objectContaining({ where: { organizationId: 'org', userId: { in: ['one', 'two'] } } }));
 });
 it('rejects assignees outside the company before creating any task', async () => {
  await expect(taskService.approveAiTasks(ctx, { projectId: 'project', tasks: [{ title: 'Task', priority: 'MEDIUM', assigneeIds: ['outsider'] }] })).rejects.toMatchObject({ code: 'INVALID_ASSIGNEE' });
  expect(mocks.create).not.toHaveBeenCalled();
 });
 it('supports legacy single assignees and clearing all assignees', async () => {
  await taskService.approveAiTasks(ctx, { projectId: 'project', tasks: [{ title: 'Single', priority: 'MEDIUM', assigneeId: 'one' }, { title: 'Cleared', priority: 'MEDIUM', assigneeId: 'one', assigneeIds: [] }] });
  expect(mocks.create).toHaveBeenNthCalledWith(1, expect.objectContaining({ data: expect.objectContaining({ assigneeIds: ['one'] }) }));
  expect(mocks.create).toHaveBeenNthCalledWith(2, expect.objectContaining({ data: expect.objectContaining({ assigneeId: null, assigneeIds: [] }) }));
 });
 it('retains multiple UUID assignees in request validation', () => {
  const ids = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222'];
  expect(singleAiTaskItemSchema.parse({ title: 'Task', assigneeIds: ids }).assigneeIds).toEqual(ids);
 });
});
