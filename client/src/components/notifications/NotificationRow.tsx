import { Link } from 'react-router-dom';
import { Bell, CheckSquare, FileText, FolderKanban, MessageSquare, Users, Video, Settings } from 'lucide-react';
import { NotificationItem } from './useNotifications.js';
import { cn } from '../../lib/utils.js';
const icons = { PROJECT: FolderKanban, TASK: CheckSquare, INVOICE: FileText, MEETING: Video, CHAT_ROOM: MessageSquare, CLIENT: Users, INVITE: Users, MEMBERSHIP: Users, ORGANIZATION: Settings };
export function NotificationRow({ item, onClick }: { item: NotificationItem; onClick?: () => void }) {
  const Icon = icons[item.category as keyof typeof icons] || Bell;
  return <Link to={item.href} onClick={onClick} className={cn('flex items-start gap-3 rounded-xl px-3 py-3 text-left transition hover:bg-indigo-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#535C91]/40', item.isUnseen && 'bg-blue-50/60')}>
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-[#535C91]"><Icon className="h-4 w-4" /></span>
    <span className="min-w-0 flex-1">
      <span className="flex items-center justify-between gap-2"><span className="text-xs font-semibold text-slate-900">{item.title}</span>{item.isUnseen && <span aria-label="Unseen" className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-600" />}</span>
      <span className="mt-1 block break-words text-xs leading-relaxed text-slate-500">{item.description}</span>
      <time dateTime={item.createdAt} className="mt-1.5 block text-[10px] text-slate-400">{new Date(item.createdAt).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</time>
    </span>
  </Link>;
}
