import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Loader2, ArrowRight } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.js';
import { useNotifications, useSeeNotifications } from './useNotifications.js';
import { NotificationRow } from './NotificationRow.js';
export function NotificationBell() {
  const { activeOrgId, user, currentRole } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const query = useNotifications();
  const seen = useSeeNotifications(query.data, open && !query.isFetching && !query.isError);
  const count = query.isError ? 0 : query.data?.unseenCount || 0;
  useEffect(() => { setOpen(false); }, [activeOrgId, user?.id, currentRole]);
  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); trigger.current?.focus(); } };
    document.addEventListener('mousedown', close); document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', escape); };
  }, [open]);
  return <div ref={ref} className="relative shrink-0">
    <button ref={trigger} type="button" aria-label={count ? `Notifications, ${count} unseen` : 'Notifications'} aria-expanded={open} aria-controls={open ? 'notification-dropdown' : undefined} onClick={() => { setOpen(value => !value); query.refetch(); }} title="Notifications" className="relative flex h-10 w-10 items-center justify-center rounded-xl text-slate-300 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-300">
      <Bell className="h-5 w-5" />
      {count > 0 && <span aria-hidden="true" className="absolute -right-0.5 -top-0.5 flex min-w-4 h-4 items-center justify-center rounded-full border-2 border-[#070F2B] bg-blue-600 px-1 text-[9px] font-bold text-white">{count > 9 ? '9+' : count}</span>}
    </button>
    {open && <section id="notification-dropdown" aria-label="Latest notifications" className="fixed left-3 right-3 top-[4.5rem] z-50 flex max-h-[calc(100dvh-5.5rem)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-[380px]">
      <div className="flex shrink-0 items-center justify-between border-b border-slate-100 px-5 py-4"><h2 className="text-sm font-bold text-slate-900">Notifications</h2><span className="text-[10px] font-medium text-[#535C91]">Latest 10</span></div>
      <div className="min-h-0 max-h-[min(60dvh,480px)] overflow-y-auto overscroll-contain p-2">
        {query.isLoading || query.isFetching ? <div role="status" className="flex justify-center p-8"><Loader2 className="h-5 w-5 animate-spin text-[#535C91]" /></div> : query.isError ? <div role="alert" className="p-5 text-center text-xs text-slate-500">Unable to load notifications. <button onClick={() => query.refetch()} className="text-blue-600 underline">Try again</button></div> : query.data?.items.length ? query.data.items.map(item => <NotificationRow key={item.id} item={item} onClick={() => setOpen(false)} />) : <div className="flex flex-col items-center gap-2 p-8 text-center"><CheckCheck className="h-7 w-7 text-[#9290C3]" /><p className="text-xs font-semibold text-slate-700">You're all caught up</p><p className="text-xs text-slate-400">Workspace updates will appear here.</p></div>}
        {seen.isError && <p role="alert" className="px-3 py-2 text-[10px] text-amber-700">Couldn't update seen status. Reopen to try again.</p>}
      </div>
      <Link to="/notifications" onClick={() => setOpen(false)} className="flex shrink-0 items-center justify-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-3 text-xs font-semibold text-[#535C91] hover:bg-indigo-50">View all notifications <ArrowRight className="h-3.5 w-3.5" /></Link>
    </section>}
  </div>;
}
