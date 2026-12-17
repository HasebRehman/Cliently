import { beforeEach, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ generate: vi.fn(), model: vi.fn(), env: { GEMINI_API_KEY: 'test-key', GEMINI_MODEL: 'gemini-3.5-flash-lite' } }));
vi.mock('../config/env.js', () => ({ env: mocks.env }));
vi.mock('pdf-parse', () => ({ default: vi.fn() }));
vi.mock('@google/generative-ai', () => ({ GoogleGenerativeAI: class { getGenerativeModel = mocks.model; } }));
import { TaskAiService } from '../modules/tasks/task.ai.service.js';
const input = { projectName: 'Website', documents: [{ fileName: 'requirements.txt', fileType: 'txt', text: 'Build a website' }] };
beforeEach(() => { vi.clearAllMocks(); mocks.env.GEMINI_MODEL = 'gemini-3.5-flash-lite'; mocks.model.mockReturnValue({ generateContent: mocks.generate }); });
it('uses the supported configured model with JSON output and a timeout', async () => {
 mocks.generate.mockResolvedValue({ response: { text: () => JSON.stringify([{ title: 'Build homepage', priority: 'HIGH' }]) } });
 const tasks = await new TaskAiService().generateTasksFromRequirements(input);
 expect(mocks.model).toHaveBeenCalledWith({ model: 'gemini-3.5-flash-lite', generationConfig: { responseMimeType: 'application/json' } });
 expect(mocks.generate).toHaveBeenCalledWith(expect.any(Array), { timeout: 60000 });
 expect(tasks[0]).toMatchObject({ title: 'Build homepage', priority: 'HIGH' });
});
it('honors a model override', async () => {
 mocks.env.GEMINI_MODEL = 'supported-custom-model';
 mocks.generate.mockResolvedValue({ response: { text: () => '[{"title":"Test"}]' } });
 await new TaskAiService().generateTasksFromRequirements(input);
 expect(mocks.model).toHaveBeenCalledWith(expect.objectContaining({ model: 'supported-custom-model' }));
});
it.each([[404, 'AI_MODEL_UNAVAILABLE'], [403, 'AI_CONFIG_ERROR'], [429, 'AI_RATE_LIMITED'], [503, 'AI_GENERATION_FAILED']])('reports provider status %s without trying deprecated fallback models', async (status, code) => {
 mocks.generate.mockRejectedValue({ status, message: 'provider message with sensitive diagnostics' });
 await expect(new TaskAiService().generateTasksFromRequirements(input)).rejects.toMatchObject({ code });
 expect(mocks.generate).toHaveBeenCalledOnce(); expect(mocks.model).toHaveBeenCalledOnce();
});
it('reports an empty generated task list clearly', async () => {
 mocks.generate.mockResolvedValue({ response: { text: () => '[]' } });
 await expect(new TaskAiService().generateTasksFromRequirements(input)).rejects.toMatchObject({ code: 'AI_INVALID_RESPONSE' });
});
