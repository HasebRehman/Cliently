import type { Task } from '../../types/task.js';

export function TaskAssigneeAvatars({ task }: { task: Task }) {
  const assignees = task.assignees?.length ? task.assignees : task.assignee ? [task.assignee] : [];
  if (!assignees.length) return <span className="text-xs text-slate-500">Unassigned</span>;
  return (
    <div className="flex items-center -space-x-2 py-0.5">
      {assignees.map((assignee) => {
        const name = `${assignee.firstName || ''} ${assignee.lastName || ''}`.trim() || assignee.email || 'Team member';
        const initials = `${assignee.firstName?.[0] || ''}${assignee.lastName?.[0] || ''}` || 'U';
        return (
          <span key={assignee.id} title={name} aria-label={name} tabIndex={0} className="relative inline-flex w-8 h-8 rounded-full overflow-hidden shrink-0 items-center justify-center bg-[#1B1A55] text-white text-[11px] font-bold uppercase border-2 border-white shadow-sm hover:z-10 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#535C91]">
            {initials}
            {assignee.avatarUrl && <img key={assignee.avatarUrl} src={assignee.avatarUrl} alt={name} className="absolute inset-0 w-full h-full object-cover" onError={(event) => { event.currentTarget.style.display = 'none'; }} />}
          </span>
        );
      })}
    </div>
  );
}
