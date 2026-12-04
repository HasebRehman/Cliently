import { useAuth } from '../../contexts/AuthContext.js';
import { useState, useEffect } from 'react';
import { Bell, CheckCheck, Loader2 } from 'lucide-react';
import { useNotifications, useSeeNotifications } from '../../components/notifications/useNotifications.js';
import { NotificationRow } from '../../components/notifications/NotificationRow.js';
import { Pagination } from '../../components/ui/Pagination.js';
export function NotificationsPage() {
  const { activeOrgId } = useAuth();
  const [page, setPage] = useState(1);
  useEffect(() => { setPage(1); }, [activeOrgId]);
  const query = useNotifications(page, 20);
  const seen = useSeeNotifications(query.data, !query.isFetching && !query.isError);
  return <div className="space-y-6 pb-6">
    <div className="rounded-3xl bg-gradient-to-br from-[#070F2B] via-[#121637] to-[#1B1A55] p-6 sm:p-8 text-white"><div className="flex items-center gap-4"><span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-white/5"><Bell className="h-6 w-6 text-indigo-200" /></span><div><h1 className="text-3xl font-bold tracking-tight">Notifications</h1><p className="mt-2 text-sm text-slate-300">Keep up with your projects, team, and workspace updates.</p></div></div></div>
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-semibold text-slate-900">All notifications</h2>{query.data && <span className="text-xs text-slate-400">{query.data.pagination.total} updates</span>}</div>
      {query.isLoading ? <div role="status" className="flex justify-center p-12"><Loader2 className="h-6 w-6 animate-spin text-[#535C91]" /></div> : query.isError ? <div role="alert" className="p-10 text-center text-sm text-slate-500">Unable to load notifications. <button onClick={() => query.refetch()} className="text-blue-600 underline">Try again</button></div> : query.data?.items.length ? <div className="divide-y divide-slate-100 px-3 py-2 sm:px-5">{query.data.items.map(item => <NotificationRow key={item.id} item={item} />)}</div> : <div className="flex flex-col items-center gap-3 p-12 text-center"><CheckCheck className="h-10 w-10 text-[#9290C3]" /><h3 className="text-sm font-semibold text-slate-800">No notifications yet</h3><p className="text-xs text-slate-400">Updates you have access to will appear here.</p></div>}
      {seen.isError && <p role="alert" className="px-6 pb-4 text-xs text-amber-700">Couldn't update seen status. Refresh to try again.</p>}
      {query.data && query.data.pagination.totalPages > 1 && <div className="border-t border-slate-100 p-4"><Pagination currentPage={page} totalPages={query.data.pagination.totalPages} totalItems={query.data.pagination.total} onPageChange={setPage} /></div>}
    </div>
  </div>;
}
