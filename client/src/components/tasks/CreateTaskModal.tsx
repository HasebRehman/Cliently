import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { api } from '../../lib/apiClient.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Project } from '../../types/project.js';
import { TaskPriority, TaskStatus } from '../../types/task.js';
import { X, CheckSquare, Clock, User, Loader2, FolderKanban, ChevronDown, Check } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import { DatePicker } from '../ui/DatePicker.js';

interface TeamMember {
  id: string;
  userId: string;
  role?: string;
  projectId?: string | null;
  projectIds?: string[];
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    avatarUrl?: string | null;
  };
}

interface CreateTaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskCreated: () => void;
  initialProjectId?: string;
}

const PRIORITY_OPTIONS: { value: TaskPriority; label: string; dotColor: string }[] = [
  { value: 'LOW', label: 'Low', dotColor: 'bg-emerald-500' },
  { value: 'MEDIUM', label: 'Medium', dotColor: 'bg-amber-500' },
  { value: 'HIGH', label: 'High', dotColor: 'bg-orange-500' },
  { value: 'URGENT', label: 'Urgent ⚡', dotColor: 'bg-rose-500' },
];

const STATUS_OPTIONS: { value: TaskStatus; label: string; dotColor: string }[] = [
  { value: 'TODO', label: 'To Do', dotColor: 'bg-slate-400' },
  { value: 'IN_PROGRESS', label: 'In Progress', dotColor: 'bg-blue-500' },
  { value: 'REVIEW', label: 'In Review', dotColor: 'bg-purple-500' },
  { value: 'COMPLETED', label: 'Complete', dotColor: 'bg-emerald-500' },
  { value: 'DONE', label: 'Done', dotColor: 'bg-emerald-600' },
];

export const CreateTaskModal: React.FC<CreateTaskModalProps> = ({
  isOpen,
  onClose,
  onTaskCreated,
  initialProjectId,
}) => {
  const { success: toastSuccess, error: toastError } = useToast();

  const [projects, setProjects] = useState<Project[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [isLoadingMetadata, setIsLoadingMetadata] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form fields
  const [projectId, setProjectId] = useState(initialProjectId || '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('MEDIUM');
  const [status, setStatus] = useState<TaskStatus>('TODO');
  const [dueDate, setDueDate] = useState('');
  const [estimatedHours, setEstimatedHours] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);

  // Dropdown open states
  const [openDropdown, setOpenDropdown] = useState<'project' | 'priority' | 'status' | 'assignee' | null>(null);

  const projectRef = useRef<HTMLDivElement>(null);
  const priorityRef = useRef<HTMLDivElement>(null);
  const statusRef = useRef<HTMLDivElement>(null);
  const assigneeRef = useRef<HTMLDivElement>(null);

  const dropdownMenuRef = useRef<HTMLDivElement>(null);
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({ position: 'fixed', zIndex: 1000 });

  useLayoutEffect(() => {
    if (!isOpen || !openDropdown) return;
    const anchor = { project: projectRef, priority: priorityRef, status: statusRef, assignee: assigneeRef }[openDropdown];
    const place = () => {
      if (!anchor.current || !dropdownMenuRef.current) return;
      const rect = anchor.current.querySelector('button')?.getBoundingClientRect();
      if (!rect) return;
      const padding = 12;
      const gap = 6;
      const height = Math.min(openDropdown === 'assignee' ? 256 : 224, dropdownMenuRef.current.scrollHeight || 224);
      const below = Math.max(0, window.innerHeight - rect.bottom - padding - gap);
      const above = Math.max(0, rect.top - padding - gap);
      const upward = below < height && above > below;
      const maxHeight = Math.min(height, upward ? above : below);
      const width = Math.min(rect.width, window.innerWidth - padding * 2);
      setDropdownStyle({ position: 'fixed', zIndex: 1000, width, maxHeight,
        left: Math.max(padding, Math.min(rect.left, window.innerWidth - width - padding)),
        top: upward ? rect.top - gap - maxHeight : rect.bottom + gap,
      });
    };
    const closeOnScroll = (event: Event) => {
      if (!dropdownMenuRef.current?.contains(event.target as Node)) setOpenDropdown(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      setOpenDropdown(null);
      anchor.current?.querySelector('button')?.focus();
    };
    place();
    window.addEventListener('resize', place);
    document.addEventListener('scroll', closeOnScroll, true);
    window.addEventListener('keydown', escape, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', closeOnScroll, true);
      window.removeEventListener('keydown', escape, true);
    };
  }, [openDropdown, isOpen]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!dropdownMenuRef.current?.contains(target) && (
        (openDropdown === 'project' && projectRef.current && !projectRef.current.contains(target)) ||
        (openDropdown === 'priority' && priorityRef.current && !priorityRef.current.contains(target)) ||
        (openDropdown === 'status' && statusRef.current && !statusRef.current.contains(target)) ||
        (openDropdown === 'assignee' && assigneeRef.current && !assigneeRef.current.contains(target))
      )) {
        setOpenDropdown(null);
      }
    };
    if (openDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [openDropdown]);

  useEffect(() => {
    if (isOpen) {
      setOpenDropdown(null);
      setIsLoadingMetadata(true);
      Promise.all([
        api.get<Project[]>('/projects'),
        api.get<TeamMember[]>('/members'),
      ])
        .then(([projectsRes, membersRes]) => {
          const projs = Array.isArray(projectsRes) ? projectsRes : (projectsRes as any)?.data || [];
          const mems = Array.isArray(membersRes) ? membersRes : (membersRes as any)?.data || [];
          setProjects(projs);
          setMembers(mems);
          if (initialProjectId) {
            setProjectId(initialProjectId);
          } else if (projs.length > 0 && !projectId) {
            setProjectId(projs[0].id);
          }
        })
        .catch((err) => {
          console.error('Failed to load projects/members:', err);
        })
        .finally(() => {
          setIsLoadingMetadata(false);
        });
    }
  }, [isOpen, initialProjectId]);

  // Lock before painting and restore only the scroll state this modal changed.
  useLayoutEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, [isOpen]);

  // Filter members assigned to the currently selected project + Organization Owner
  // MUST be called before early returns to satisfy React Rules of Hooks
  const assignableMembers = React.useMemo(() => {
    const targetProjectId = projectId;
    const seenUserIds = new Set<string>();

    return members.filter((m) => {
      // 1. Exclude clients
      if (m.role === 'CLIENT') return false;

      const uid = m.userId || m.user?.id || m.id;
      if (seenUserIds.has(uid)) return false;

      // 2. The Owner of the organization is always assignable
      const isOwner = m.role === 'OWNER';

      // 3. Team Member assigned to this specific project
      const pids: string[] = Array.isArray(m.projectIds) ? m.projectIds : [];
      const isAssignedToProject = Boolean(
        targetProjectId &&
        (m.projectId === targetProjectId || pids.includes(targetProjectId))
      );

      // 4. Always preserve currently selected assignees if any exists
      const isCurrentAssignee = assigneeIds.includes(uid) || assigneeIds.includes(m.id);

      if (isOwner || isAssignedToProject || isCurrentAssignee) {
        seenUserIds.add(uid);
        return true;
      }

      return false;
    });
  }, [members, projectId, assigneeIds]);

  const handleToggleAssignee = (uid: string) => {
    setAssigneeIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectId) {
      toastError('Please select a project for this task.');
      return;
    }
    if (!title.trim()) {
      toastError('Task title is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      await api.post('/tasks', {
        projectId,
        title: title.trim(),
        description: description.trim() || undefined,
        priority,
        status,
        dueDate: dueDate ? new Date(dueDate).toISOString() : undefined,
        estimatedHours: estimatedHours ? parseFloat(estimatedHours) : undefined,
        assigneeId: assigneeIds[0] || undefined,
        assigneeIds: assigneeIds,
      });

      toastSuccess('Task created successfully!');
      onTaskCreated();
      onClose();
      // Reset
      setTitle('');
      setDescription('');
      setDueDate('');
      setEstimatedHours('');
      setAssigneeIds([]);
      setOpenDropdown(null);
    } catch (err: any) {
      toastError(err?.message || 'Failed to create task');
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedProject = projects.find((p) => p.id === projectId);
  const selectedMembersList = members.filter((m) => {
    const uid = m.userId || m.user?.id || m.id;
    return assigneeIds.includes(uid) || assigneeIds.includes(m.id);
  });



  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 md:p-8 bg-slate-900/60 backdrop-blur-sm task-modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col h-[min(88dvh,760px)] my-auto task-modal-panel">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-[#070F2B] text-white border-b border-[#1B1A55] shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#1B1A55] border border-[#535C91]/50 flex items-center justify-center text-blue-400">
              <CheckSquare className="w-5 h-5 text-[#9290C3]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight font-heading">Create New Task</h2>
              <p className="text-[11px] text-[#9290C3]">Assign and track actionable deliverables</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Scrollable Form Body */}
          <div className={cn("flex-1 overflow-y-auto p-6 space-y-4 no-scrollbar", isLoadingMetadata && "flex items-center justify-center")}>
            {isLoadingMetadata ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-[#535C91]" />
              <span className="text-xs font-semibold text-slate-500 font-heading">Loading project data...</span>
            </div>
          ) : (
            <>
              {/* Project Selection */}
              <div ref={projectRef} className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                  Project <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(openDropdown === 'project' ? null : 'project')}
                    className={cn(
                      "w-full flex items-center justify-between px-3.5 py-2.5 bg-white border rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer",
                      "focus:outline-none focus:ring-4 focus:ring-[#535C91]/15",
                      openDropdown === 'project'
                        ? "border-[#535C91] ring-4 ring-[#535C91]/15"
                        : "border-slate-300 hover:border-slate-400"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      <div className="w-6 h-6 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
                        <FolderKanban className="w-3.5 h-3.5 text-blue-600" />
                      </div>
                      <span className={cn("truncate text-xs sm:text-sm", selectedProject ? "text-slate-900 font-semibold" : "text-slate-400 font-normal")}>
                        {selectedProject ? selectedProject.name : "Select a project..."}
                      </span>
                    </div>
                    <ChevronDown
                      className={cn(
                        "w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200",
                        openDropdown === 'project' && "rotate-180 text-[#535C91]"
                      )}
                    />
                  </button>

                  {openDropdown === 'project' && createPortal(
                    <div ref={dropdownMenuRef} style={dropdownStyle} data-task-dropdown="project" className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 max-h-56 overflow-y-auto">
                      {projects.length === 0 ? (
                        <div className="px-3 py-3 text-center text-xs text-slate-400">
                          No projects available
                        </div>
                      ) : (
                        projects.map((p) => {
                          const isSelected = projectId === p.id;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => {
                                setProjectId(p.id);
                                setOpenDropdown(null);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer my-0.5",
                                isSelected
                                  ? "bg-blue-50 text-blue-700 font-semibold"
                                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                <FolderKanban className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span className="truncate">{p.name}</span>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>, document.body
                  )}
                </div>
              </div>

              {/* Task Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 font-heading">
                  Task Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Design responsive landing page wireframe"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#535C91] focus:ring-4 focus:ring-[#535C91]/15 hover:border-slate-400 transition"
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5 font-heading">
                  Description
                </label>
                <textarea
                  rows={3}
                  placeholder="Detailed requirements, technical steps, acceptance criteria..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#535C91] focus:ring-4 focus:ring-[#535C91]/15 hover:border-slate-400 transition resize-none"
                />
              </div>

              {/* Priority & Status */}
              <div className="grid grid-cols-2 gap-4">
                {/* Custom Priority Dropdown */}
                <div ref={priorityRef} className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                    Priority
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(openDropdown === 'priority' ? null : 'priority')}
                      className={cn(
                        "w-full flex items-center justify-between px-3.5 py-2.5 bg-white border rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer",
                        "focus:outline-none focus:ring-4 focus:ring-[#535C91]/15",
                        openDropdown === 'priority'
                          ? "border-[#535C91] ring-4 ring-[#535C91]/15"
                          : "border-slate-300 hover:border-slate-400"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", PRIORITY_OPTIONS.find((p) => p.value === priority)?.dotColor || "bg-amber-500")} />
                        <span className="truncate text-slate-900 font-semibold">
                          {PRIORITY_OPTIONS.find((p) => p.value === priority)?.label || "Medium"}
                        </span>
                      </div>
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200",
                          openDropdown === 'priority' && "rotate-180 text-[#535C91]"
                        )}
                      />
                    </button>

                    {openDropdown === 'priority' && createPortal(
                      <div ref={dropdownMenuRef} style={dropdownStyle} data-task-dropdown="priority" className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5">
                        {PRIORITY_OPTIONS.map((opt) => {
                          const isSelected = priority === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setPriority(opt.value);
                                setOpenDropdown(null);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer my-0.5",
                                isSelected
                                  ? "bg-blue-50 text-blue-700 font-semibold"
                                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                <span className={cn("w-2 h-2 rounded-full shrink-0", opt.dotColor)} />
                                <span>{opt.label}</span>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>, document.body
                    )}
                  </div>
                </div>

                {/* Custom Status Dropdown */}
                <div ref={statusRef} className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                    Status
                  </label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenDropdown(openDropdown === 'status' ? null : 'status')}
                      className={cn(
                        "w-full flex items-center justify-between px-3.5 py-2.5 bg-white border rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer",
                        "focus:outline-none focus:ring-4 focus:ring-[#535C91]/15",
                        openDropdown === 'status'
                          ? "border-[#535C91] ring-4 ring-[#535C91]/15"
                          : "border-slate-300 hover:border-slate-400"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 pr-2">
                        <span className={cn("w-2 h-2 rounded-full shrink-0", STATUS_OPTIONS.find((s) => s.value === status)?.dotColor || "bg-slate-400")} />
                        <span className="truncate text-slate-900 font-semibold">
                          {STATUS_OPTIONS.find((s) => s.value === status)?.label || "To Do"}
                        </span>
                      </div>
                      <ChevronDown
                        className={cn(
                          "w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200",
                          openDropdown === 'status' && "rotate-180 text-[#535C91]"
                        )}
                      />
                    </button>

                    {openDropdown === 'status' && createPortal(
                      <div ref={dropdownMenuRef} style={dropdownStyle} data-task-dropdown="status" className="bg-white border border-slate-200 rounded-xl shadow-xl p-1.5">
                        {STATUS_OPTIONS.map((opt) => {
                          const isSelected = status === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() => {
                                setStatus(opt.value);
                                setOpenDropdown(null);
                              }}
                              className={cn(
                                "w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-colors text-left cursor-pointer my-0.5",
                                isSelected
                                  ? "bg-blue-50 text-blue-700 font-semibold"
                                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                <span className={cn("w-2 h-2 rounded-full shrink-0", opt.dotColor)} />
                                <span>{opt.label}</span>
                              </div>
                              {isSelected && <Check className="w-4 h-4 text-blue-600 shrink-0" />}
                            </button>
                          );
                        })}
                      </div>, document.body
                    )}
                  </div>
                </div>
              </div>

              {/* Due Date & Estimated Hours */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                    Due Date
                  </label>
                  <DatePicker
                    value={dueDate}
                    onChange={setDueDate}
                    placeholder="Select due date..."
                    position="bottom"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                    Est. Hours
                  </label>
                  <div className="relative">
                    <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      max="500"
                      placeholder="e.g. 8"
                      value={estimatedHours}
                      onChange={(e) => setEstimatedHours(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl pl-9 pr-3.5 py-2.5 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#535C91] focus:ring-4 focus:ring-[#535C91]/15 hover:border-slate-400 transition"
                    />
                  </div>
                </div>
              </div>

              {/* Assignee Multi-Select */}
              <div ref={assigneeRef} className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider font-heading">
                    Assign To Team Members
                  </label>
                  {assigneeIds.length > 0 && (
                    <span className="text-[11px] font-bold text-[#535C91] bg-[#535C91]/10 px-2 py-0.5 rounded-full">
                      {assigneeIds.length} {assigneeIds.length === 1 ? 'member' : 'members'} selected
                    </span>
                  )}
                </div>
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenDropdown(openDropdown === 'assignee' ? null : 'assignee')}
                    className={cn(
                      "w-full flex items-center justify-between px-3.5 py-2.5 bg-white border rounded-xl text-xs sm:text-sm font-medium transition-all text-left cursor-pointer",
                      "focus:outline-none focus:ring-4 focus:ring-[#535C91]/15",
                      openDropdown === 'assignee'
                        ? "border-[#535C91] ring-4 ring-[#535C91]/15"
                        : "border-slate-300 hover:border-slate-400"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 pr-2">
                      {selectedMembersList.length === 0 ? (
                        <>
                          <div className="w-6 h-6 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0 text-slate-500">
                            <User className="w-3.5 h-3.5" />
                          </div>
                          <span className="truncate text-xs sm:text-sm text-slate-500 font-medium">
                            Unassigned (Click to assign members)
                          </span>
                        </>
                      ) : (
                        <div className="flex items-center gap-2 min-w-0">
                          {/* Overlapping avatar stack */}
                          <div className="flex items-center -space-x-1.5 shrink-0 overflow-hidden">
                            {selectedMembersList.slice(0, 3).map((m) => {
                              const initials =
                                (m.user?.firstName?.[0] || '') + (m.user?.lastName?.[0] || '') || 'U';
                              return (
                                <div
                                  key={m.userId || m.id}
                                  className="relative overflow-hidden w-6 h-6 rounded-full bg-[#1B1A55] text-white border-2 border-white flex items-center justify-center text-[10px] font-bold shadow-xs uppercase shrink-0"
                                  title={`${m.user?.firstName} ${m.user?.lastName}`}
                                >
                                  {initials}
                                  {m.user?.avatarUrl && (
                                    <img key={m.user.avatarUrl} src={m.user.avatarUrl} alt={`${m.user.firstName} ${m.user.lastName}`} className="absolute inset-0 w-full h-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none'; }} />
                                  )}
                                </div>
                              );
                            })}
                            {selectedMembersList.length > 3 && (
                              <div className="w-6 h-6 rounded-full bg-slate-200 text-slate-700 border-2 border-white flex items-center justify-center text-[9px] font-extrabold shadow-xs shrink-0">
                                +{selectedMembersList.length - 3}
                              </div>
                            )}
                          </div>
                          <span className="truncate text-xs sm:text-sm text-slate-900 font-semibold">
                            {selectedMembersList.length === 1
                              ? `${selectedMembersList[0].user?.firstName} ${selectedMembersList[0].user?.lastName}`
                              : `${selectedMembersList.length} Team Members Assigned`}
                          </span>
                        </div>
                      )}
                    </div>
                    <ChevronDown
                      className={cn(
                        "w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200",
                        openDropdown === 'assignee' && "rotate-180 text-[#535C91]"
                      )}
                    />
                  </button>

                  {openDropdown === 'assignee' && createPortal(
                    <div ref={dropdownMenuRef} style={dropdownStyle} data-task-dropdown="assignee" className="bg-white border border-slate-200 rounded-xl shadow-xl p-2 max-h-64 overflow-y-auto">
                      {/* Dropdown Toolbar */}
                      <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100 mb-1.5 text-xs">
                        <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                          Select Assignees
                        </span>
                        <div className="flex items-center gap-2">
                          {assignableMembers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const allIds = assignableMembers.map((m) => m.userId || m.id);
                                const areAllSelected = allIds.every((id) => assigneeIds.includes(id));
                                setAssigneeIds(areAllSelected ? [] : allIds);
                              }}
                              className="text-[11px] font-bold text-[#535C91] hover:text-[#070F2B] transition cursor-pointer"
                            >
                              {assignableMembers.every((m) => assigneeIds.includes(m.userId || m.id))
                                ? 'Deselect All'
                                : 'Select All'}
                            </button>
                          )}
                          {assigneeIds.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setAssigneeIds([])}
                              className="text-[11px] font-bold text-rose-600 hover:text-rose-700 transition cursor-pointer"
                            >
                              Clear
                            </button>
                          )}
                        </div>
                      </div>

                      {assignableMembers.length === 0 ? (
                        <div className="p-3 text-center text-xs text-slate-400">
                          No team members available for this project.
                        </div>
                      ) : (
                        assignableMembers.map((m) => {
                          const val = m.userId || m.id;
                          const isSelected = assigneeIds.includes(val);

                          return (
                            <div
                              key={val}
                              onClick={() => handleToggleAssignee(val)}
                              className={cn(
                                "w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer my-0.5 select-none",
                                isSelected
                                  ? "bg-blue-50/80 text-blue-900 font-semibold"
                                  : "text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                              )}
                            >
                              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                                {/* Styled Checkbox */}
                                <div
                                  className={cn(
                                    "w-4 h-4 rounded-md border flex items-center justify-center shrink-0 transition-colors",
                                    isSelected
                                      ? "bg-[#1B1A55] border-[#1B1A55] text-white"
                                      : "border-slate-300 bg-white"
                                  )}
                                >
                                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                                </div>

                                <div className="min-w-0 truncate flex items-center gap-1.5">
                                  <span className="font-semibold text-slate-900 truncate">
                                    {m.user?.firstName} {m.user?.lastName}
                                  </span>
                                  {m.role === 'OWNER' && (
                                    <span className="px-1.5 py-0.2 text-[9px] font-extrabold uppercase tracking-wider rounded bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                                      Owner
                                    </span>
                                  )}
                                  <span className="text-[11px] text-slate-400 truncate">
                                    ({m.user?.email})
                                  </span>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}

                      <div className="pt-2 mt-1 border-t border-slate-100 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setOpenDropdown(null)}
                          className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition cursor-pointer"
                        >
                          Done
                        </button>
                      </div>
                    </div>, document.body
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Form Actions Footer pinned to bottom */}
        <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 text-xs font-bold hover:bg-slate-100 transition cursor-pointer font-heading"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isLoadingMetadata}
              className={cn(
                'px-5 py-2.5 rounded-xl bg-[#535C91] hover:bg-[#434a78] text-white text-xs font-bold shadow-md shadow-[#535C91]/20 transition flex items-center gap-2 cursor-pointer font-heading',
                isSubmitting && 'opacity-60 cursor-not-allowed'
              )}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Creating Task...</span>
                </>
              ) : (
                <>
                  <CheckSquare className="w-4 h-4" />
                  <span>Create Task</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined'
    ? createPortal(modalContent, document.body)
    : modalContent;
};
