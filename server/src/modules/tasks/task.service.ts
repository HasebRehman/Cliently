import path from 'path';
import fs from 'fs';
import { prisma } from '../../lib/prisma.js';
import { realtimeChat } from '../../lib/ws.js';
import { TenantContext } from '../../types/express.js';
import { AppError } from '../../middlewares/errorHandler.js';
import {
  CreateTaskInput,
  UpdateTaskInput,
  TaskQueryInput,
  SingleAiTaskItem,
} from './task.schema.js';
import { taskAiService, ExtractedDocument } from './task.ai.service.js';

export class TaskService {
  /**
   * Helper to enrich tasks with full list of assignees based on assigneeIds and assigneeId
   */
  private async enrichTasksWithAssignees(tasks: any[]) {
    if (!tasks || tasks.length === 0) return [];

    const allUserIds = new Set<string>();
    for (const t of tasks) {
      if (t.assigneeId) allUserIds.add(t.assigneeId);
      if (Array.isArray(t.assigneeIds)) {
        for (const uid of t.assigneeIds) {
          if (uid) allUserIds.add(uid);
        }
      }
    }

    const users = allUserIds.size > 0
      ? await prisma.user.findMany({
          where: { id: { in: Array.from(allUserIds) } },
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        })
      : [];

    const userMap = new Map(users.map((u) => [u.id, u]));

    return tasks.map((t) => {
      const rawIds = Array.isArray(t.assigneeIds) && t.assigneeIds.length > 0
        ? (t.assigneeIds as string[])
        : (t.assigneeId ? [t.assigneeId as string] : []);
      const ids: string[] = Array.from(new Set(rawIds));
      const assignees = ids.map((id) => userMap.get(id)).filter((u): u is NonNullable<typeof u> => Boolean(u));
      return {
        ...t,
        assigneeIds: ids,
        assignees,
        assignee: assignees[0] || t.assignee || null,
      };
    });
  }

  private async enrichTaskWithAssignees(task: any) {
    const [enriched] = await this.enrichTasksWithAssignees([task]);
    return enriched;
  }

  /**
   * List tasks for organization with role-based visibility and filters
   */
  async listTasks(ctx: TenantContext, query: TaskQueryInput) {
    const page = query.page || 1;
    const limit = query.limit || 50;
    const skip = (page - 1) * limit;

    const where: any = {
      organizationId: ctx.organizationId,
    };

    // If role is MEMBER, team members are only able to see their own assigned tasks
    if (ctx.role === 'MEMBER') {
      where.OR = [
        { assigneeId: ctx.userId },
        { assigneeIds: { has: ctx.userId } },
      ];
      if (query.projectId) {
        where.projectId = query.projectId;
      }
    } else if (ctx.role === 'CLIENT') {
      const client = await prisma.client.findFirst({
        where: { userId: ctx.userId, organizationId: ctx.organizationId },
      });
      if (client) {
        where.project = { clientId: client.id };
      } else {
        where.project = { clientId: ctx.userId };
      }
      if (query.projectId) {
        where.projectId = query.projectId;
      }
    } else {
      if (query.projectId) {
        where.projectId = query.projectId;
      }
      if (query.assigneeId) {
        where.OR = [
          { assigneeId: query.assigneeId },
          { assigneeIds: { has: query.assigneeId } },
        ];
      }
    }

    if (query.search?.trim()) {
      const s = query.search.trim();
      where.OR = [
        { title: { contains: s, mode: 'insensitive' } },
        { description: { contains: s, mode: 'insensitive' } },
        { project: { name: { contains: s, mode: 'insensitive' } } },
      ];
    }

    const [tasks, total] = await Promise.all([
      prisma.task.findMany({
        where,
        include: {
          project: {
            select: {
              id: true,
              name: true,
              status: true,
              billingType: true,
            },
          },
          assignee: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
              avatarUrl: true,
            },
          },
          createdBy: {
            select: {
              id: true,
              firstName: true,
              lastName: true,
              email: true,
            },
          },
        },
        orderBy: [{ order: 'asc' }, { createdAt: 'desc' }],
        skip,
        take: limit,
      }),
      prisma.task.count({ where }),
    ]);

    const enrichedTasks = await this.enrichTasksWithAssignees(tasks);

    return {
      data: enrichedTasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  }

  /**
   * Get single task by ID
   */
  async getTaskById(ctx: TenantContext, id: string) {
    const task = await prisma.task.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            status: true,
            billingType: true,
            clientId: true,
          },
        },
        assignee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
        createdBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
    });

    if (!task) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    // Team members can only view their own assigned tasks
    const isAssigned = task.assigneeId === ctx.userId || (Array.isArray(task.assigneeIds) && task.assigneeIds.includes(ctx.userId));
    if (ctx.role === 'MEMBER' && !isAssigned) {
      throw new AppError('You only have permission to view your own assigned tasks', 403, 'FORBIDDEN');
    }

    return this.enrichTaskWithAssignees(task);
  }

  /**
   * Create task manually
   */
  async createTask(ctx: TenantContext, data: CreateTaskInput) {
    // Validate project belongs to organization
    const project = await prisma.project.findFirst({
      where: {
        id: data.projectId,
        organizationId: ctx.organizationId,
      },
    });

    if (!project) {
      throw new AppError('Project not found in this organization', 404, 'PROJECT_NOT_FOUND');
    }

    // Extract and validate all assignees
    const rawAssigneeIds: string[] = Array.isArray(data.assigneeIds)
      ? (data.assigneeIds as string[]).filter(Boolean)
      : (data.assigneeId ? [data.assigneeId] : []);
    const assigneeIds = Array.from(new Set(rawAssigneeIds));
    const primaryAssigneeId = assigneeIds[0] || data.assigneeId || null;

    if (assigneeIds.length > 0) {
      const memberships = await prisma.membership.findMany({
        where: {
          userId: { in: assigneeIds },
          organizationId: ctx.organizationId,
        },
      });
      if (memberships.length !== assigneeIds.length) {
        throw new AppError('One or more assignees are not members of this organization', 400, 'INVALID_ASSIGNEE');
      }
    }

    const task = await prisma.task.create({
      data: {
        organizationId: ctx.organizationId,
        projectId: data.projectId,
        title: data.title,
        description: data.description,
        status: data.status || 'TODO',
        priority: data.priority || 'MEDIUM',
        dueDate: data.dueDate ? new Date(data.dueDate) : null,
        estimatedHours: data.estimatedHours,
        createdById: ctx.userId,
        assigneeId: primaryAssigneeId,
        assigneeIds,
        aiGenerated: false,
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        assignee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    const enrichedTask = await this.enrichTaskWithAssignees(task);

    realtimeChat.broadcastToOrganization(ctx.organizationId, {
      type: 'TASK_CREATED',
      task: enrichedTask,
      taskId: enrichedTask.id,
      organizationId: ctx.organizationId,
      createdBy: ctx.userId,
    });

    return enrichedTask;
  }

  /**
   * Update existing task
   */
  async updateTask(ctx: TenantContext, id: string, data: UpdateTaskInput) {
    const existing = await prisma.task.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
      },
    });

    if (!existing) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    // Team members can only update their own assigned tasks, and only update status to TODO, IN_PROGRESS, or COMPLETED
    const isAssigned = existing.assigneeId === ctx.userId || (Array.isArray(existing.assigneeIds) && existing.assigneeIds.includes(ctx.userId));
    if (ctx.role === 'MEMBER') {
      if (!isAssigned) {
        throw new AppError('You only have permission to update your own assigned tasks', 403, 'FORBIDDEN');
      }
      if (existing.status === 'DONE') {
        throw new AppError('This task has been marked as Done by the owner and cannot be changed.', 403, 'TASK_LOCKED');
      }
      if (data.status && !['TODO', 'IN_PROGRESS', 'COMPLETED'].includes(data.status)) {
        throw new AppError('Team members can only set status to To Do, In Progress, or Complete', 403, 'FORBIDDEN');
      }
      data = {
        status: data.status,
      };
    }

    let assigneeUpdate: { assigneeId?: string | null; assigneeIds?: string[] } = {};
    if (data.assigneeIds !== undefined) {
      const rawAssigneeIds: string[] = Array.isArray(data.assigneeIds) ? (data.assigneeIds as string[]).filter(Boolean) : [];
      const assigneeIds = Array.from(new Set(rawAssigneeIds));
      const primaryAssigneeId = assigneeIds[0] || null;
      if (assigneeIds.length > 0) {
        const memberships = await prisma.membership.findMany({
          where: {
            userId: { in: assigneeIds },
            organizationId: ctx.organizationId,
          },
        });
        if (memberships.length !== assigneeIds.length) {
          throw new AppError('One or more assignees are not members of this organization', 400, 'INVALID_ASSIGNEE');
        }
      }
      assigneeUpdate = {
        assigneeId: primaryAssigneeId,
        assigneeIds,
      };
    } else if (data.assigneeId !== undefined) {
      if (data.assigneeId) {
        const membership = await prisma.membership.findFirst({
          where: {
            userId: data.assigneeId,
            organizationId: ctx.organizationId,
          },
        });
        if (!membership) {
          throw new AppError('Assignee is not a member of this organization', 400, 'INVALID_ASSIGNEE');
        }
        assigneeUpdate = {
          assigneeId: data.assigneeId,
          assigneeIds: [data.assigneeId],
        };
      } else {
        assigneeUpdate = {
          assigneeId: null,
          assigneeIds: [],
        };
      }
    }

    const updated = await prisma.task.update({
      where: { id },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.priority !== undefined ? { priority: data.priority } : {}),
        ...(data.dueDate !== undefined ? { dueDate: data.dueDate ? new Date(data.dueDate) : null } : {}),
        ...(data.estimatedHours !== undefined ? { estimatedHours: data.estimatedHours } : {}),
        ...(data.order !== undefined ? { order: data.order } : {}),
        ...assigneeUpdate,
      },
      include: {
        project: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        assignee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            avatarUrl: true,
          },
        },
      },
    });

    const enrichedUpdated = await this.enrichTaskWithAssignees(updated);

    realtimeChat.broadcastToOrganization(ctx.organizationId, {
      type: 'TASK_UPDATED',
      task: enrichedUpdated,
      taskId: enrichedUpdated.id,
      status: enrichedUpdated.status,
      organizationId: ctx.organizationId,
      updatedBy: ctx.userId,
    });

    return enrichedUpdated;
  }

  /**
   * Delete task
   */
  async deleteTask(ctx: TenantContext, id: string) {
    const existing = await prisma.task.findFirst({
      where: {
        id,
        organizationId: ctx.organizationId,
      },
    });

    if (!existing) {
      throw new AppError('Task not found', 404, 'TASK_NOT_FOUND');
    }

    await prisma.task.delete({
      where: { id },
    });

    realtimeChat.broadcastToOrganization(ctx.organizationId, {
      type: 'TASK_DELETED',
      taskId: id,
      organizationId: ctx.organizationId,
      deletedBy: ctx.userId,
    });

    return { success: true, message: 'Task deleted successfully' };
  }

  /**
   * Generate tasks with AI by analyzing project requirement documents
   */
  async generateAiTasks(
    ctx: TenantContext,
    params: {
      projectId: string;
      fileIds?: string[];
      newFiles?: Express.Multer.File[];
      customInstructions?: string;
    }
  ) {
    const project = await prisma.project.findFirst({
      where: {
        id: params.projectId,
        organizationId: ctx.organizationId,
      },
      include: {
        files: true,
      },
    });

    if (!project) {
      throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }

    const documents: ExtractedDocument[] = [];

    // 1. Process existing project files if requested or if no new files provided
    const targetExistingFiles = params.fileIds && params.fileIds.length > 0
      ? project.files.filter((f) => params.fileIds!.includes(f.id))
      : (!params.newFiles || params.newFiles.length === 0)
      ? project.files
      : [];

    for (const file of targetExistingFiles) {
      try {
        const filename = path.basename(file.fileUrl);
        const candidates = [
          path.join(process.cwd(), 'uploads', 'projects', filename),
          path.join(process.cwd(), 'server', 'uploads', 'projects', filename),
        ];
        let resolvedPath = candidates.find((p) => fs.existsSync(p));

        if (!resolvedPath && (file as any).fileData) {
          const tempDir = fs.existsSync(path.join(process.cwd(), 'server', 'uploads'))
            ? path.join(process.cwd(), 'server', 'uploads', 'projects')
            : path.join(process.cwd(), 'uploads', 'projects');
          if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
          const tempPath = path.join(tempDir, filename);
          fs.writeFileSync(tempPath, Buffer.from((file as any).fileData, 'base64'));
          resolvedPath = tempPath;
        }

        if (!resolvedPath) {
          let fullPath = file.fileUrl;
          if (fullPath.startsWith('/')) {
            fullPath = fullPath.slice(1);
          }
          resolvedPath = path.isAbsolute(fullPath)
            ? fullPath
            : path.join(process.cwd(), fullPath);
        }

        const extractedText = await taskAiService.extractTextFromFile(resolvedPath, file.fileName);
        if (extractedText.trim()) {
          documents.push({
            fileName: file.fileName,
            fileType: file.fileType,
            text: extractedText,
          });
        }
      } catch (err) {
        console.warn(`Failed reading existing file ${file.fileName}:`, err);
      }
    }

    // 2. Process newly uploaded requirement files
    if (params.newFiles && params.newFiles.length > 0) {
      for (const uploadedFile of params.newFiles) {
        try {
          const extractedText = await taskAiService.extractTextFromFile(
            uploadedFile.path,
            uploadedFile.originalname
          );
          if (extractedText.trim()) {
            documents.push({
              fileName: uploadedFile.originalname,
              fileType: path.extname(uploadedFile.originalname).replace('.', ''),
              text: extractedText,
            });
          }

          // Save newly uploaded file to project if not already there
          const relativeUrl = `uploads/projects/${path.basename(uploadedFile.path)}`;
          let uploadedBase64: string | null = null;
          try {
            uploadedBase64 = fs.readFileSync(uploadedFile.path).toString('base64');
          } catch (readErr) {
            console.warn('Could not read uploadedFile for base64 backup:', readErr);
          }

          await prisma.projectFile.create({
            data: {
              organizationId: ctx.organizationId,
              projectId: project.id,
              fileName: uploadedFile.originalname,
              fileUrl: relativeUrl,
              fileType: uploadedFile.mimetype.includes('pdf') ? 'pdf' : 'word',
              fileSize: uploadedFile.size,
              fileData: uploadedBase64,
            },
          });
        } catch (err) {
          console.warn(`Failed reading uploaded file ${uploadedFile.originalname}:`, err);
        }
      }
    }

    // Check if at least one document or rich project description is available
    if (documents.length === 0 && (!project.description || project.description.length < 20)) {
      throw new AppError(
        'No requirement documents or detailed project description found to generate tasks from. Please upload requirement documents.',
        400,
        'NO_REQUIREMENT_FILES'
      );
    }

    // Call Gemini AI
    const rawAiTasks = await taskAiService.generateTasksFromRequirements({
      projectName: project.name,
      projectDescription: project.description,
      projectBillingType: project.billingType,
      projectDeadline: project.deadline,
      documents,
      customInstructions: params.customInstructions,
    });

    // Format tasks with computed due dates
    const now = Date.now();
    const formattedSuggestedTasks = rawAiTasks.map((t, idx) => {
      const days = t.suggestedDaysFromNow || (idx + 1) * 3;
      const dueDate = new Date(now + days * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      return {
        id: `ai-task-${idx + 1}-${Date.now()}`,
        title: t.title,
        description: t.description,
        priority: t.priority,
        estimatedHours: t.estimatedHours || 8,
        dueDate,
        status: 'TODO' as const,
        projectId: project.id,
        projectName: project.name,
      };
    });

    return {
      projectId: project.id,
      projectName: project.name,
      analyzedFilesCount: documents.length,
      suggestedTasks: formattedSuggestedTasks,
    };
  }

  /**
   * Approve AI-generated tasks in bulk and save them into the project
   */
  async approveAiTasks(
    ctx: TenantContext,
    params: {
      projectId: string;
      tasks: SingleAiTaskItem[];
    }
  ) {
    const project = await prisma.project.findFirst({
      where: {
        id: params.projectId,
        organizationId: ctx.organizationId,
      },
    });

    if (!project) {
      throw new AppError('Project not found', 404, 'PROJECT_NOT_FOUND');
    }

    if (!params.tasks || params.tasks.length === 0) {
      throw new AppError('No tasks provided for approval', 400, 'NO_TASKS_TO_APPROVE');
    }

    const normalizedTasks = params.tasks.map((task) => ({
      ...task,
      assigneeIds: [...new Set(task.assigneeIds ?? (task.assigneeId ? [task.assigneeId] : []))],
    }));
    const allAssigneeIds = [...new Set(normalizedTasks.flatMap((task) => task.assigneeIds))];
    if (allAssigneeIds.length) {
      const memberships = await prisma.membership.findMany({
        where: { organizationId: ctx.organizationId, userId: { in: allAssigneeIds } },
        select: { userId: true },
      });
      const allowed = new Set(memberships.map((member) => member.userId));
      if (allAssigneeIds.some((id) => !allowed.has(id))) {
        throw new AppError('One or more assignees are not members of this organization', 400, 'INVALID_ASSIGNEE');
      }
    }

    // Bulk create approved tasks inside a database transaction
    const createdTasks = await prisma.$transaction(
      normalizedTasks.map((t, index) =>
        prisma.task.create({
          data: {
            organizationId: ctx.organizationId,
            projectId: params.projectId,
            title: t.title,
            description: t.description || null,
            status: 'TODO',
            priority: t.priority || 'MEDIUM',
            dueDate: t.dueDate ? new Date(t.dueDate) : null,
            estimatedHours: t.estimatedHours || null,
            assigneeId: t.assigneeIds[0] || null,
            assigneeIds: t.assigneeIds,
            createdById: ctx.userId,
            order: index,
            aiGenerated: true,
          },
          include: {
            project: {
              select: {
                id: true,
                name: true,
                status: true,
              },
            },
            assignee: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                avatarUrl: true,
              },
            },
          },
        })
      )
    );

    const enrichedTasks = await this.enrichTasksWithAssignees(createdTasks);

    realtimeChat.broadcastToOrganization(ctx.organizationId, {
      type: 'TASKS_BULK_CREATED',
      tasks: enrichedTasks,
      projectId: params.projectId,
      organizationId: ctx.organizationId,
      createdBy: ctx.userId,
    });

    return {
      success: true,
      message: `Successfully created and approved ${createdTasks.length} tasks for project "${project.name}".`,
      data: enrichedTasks,
    };
  }
}

export const taskService = new TaskService();
