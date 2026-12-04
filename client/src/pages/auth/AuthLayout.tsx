import React from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../../components/ui/BrandLogo.js';
import { ArrowUpRight, CheckCheck, FolderKanban, MessageSquare, Users } from 'lucide-react';

interface AuthLayoutProps { title: string; description: string; children: React.ReactNode; footer?: React.ReactNode; }
export const AuthLayout: React.FC<AuthLayoutProps> = ({ title, description, children, footer }) => (
  <div className="h-dvh w-full overflow-hidden bg-white">
    <div className="h-full w-full grid lg:grid-cols-[0.95fr_1.05fr] bg-white overflow-hidden">
      <aside className="hidden lg:flex relative overflow-hidden flex-col justify-between bg-gradient-to-br from-[#070F2B] via-[#15183F] to-[#1B1A55] p-8 xl:p-12 text-white min-h-0">
        <div aria-hidden="true" className="absolute -right-28 -bottom-40 w-[500px] h-[500px] rounded-full border-[60px] border-white/[0.025]" />
        <div aria-hidden="true" className="absolute -right-40 top-24 w-96 h-96 rounded-full border border-[#9290C3]/15" />
        <Link to="/login" className="relative inline-flex items-center gap-3 self-start"><BrandLogo className="w-11 h-11" /><span className="font-extrabold text-2xl tracking-tight">Cliently<span className="text-[#9290C3]">.</span></span></Link>
        <div className="relative py-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 text-[11px] font-medium text-indigo-200"><span className="w-1.5 h-1.5 bg-indigo-300 rounded-full" />One connected workspace</span>
          <h2 className="text-4xl xl:text-[44px] leading-[1.15] font-bold tracking-tight mt-6">Great client work.<br /><span className="text-[#A8ADD2]">Less back and forth.</span></h2>
          <p className="mt-5 text-sm text-slate-300 leading-relaxed max-w-sm">Bring your clients, projects, and team together. Stay focused on the work that moves you forward.</p>
          <div className="mt-9 [@media(max-height:760px)]:hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-sm shadow-lg shadow-black/5">
            <div className="flex justify-between items-center mb-5"><span className="text-[11px] uppercase tracking-[0.16em] text-[#A8ADD2] font-semibold">Make room for better work</span><ArrowUpRight className="w-4 h-4 text-[#9290C3]" /></div>
            <div className="space-y-4">{[
              { icon: Users, title: 'Closer client connections', text: 'Keep every conversation in context.' },
              { icon: FolderKanban, title: 'Projects with a clear direction', text: 'Bring tasks, files, and milestones together.' },
              { icon: CheckCheck, title: 'Progress everyone can see', text: 'Share updates and keep work moving.' },
            ].map(item => <div key={item.title} className="flex gap-3 items-center"><span className="p-2.5 rounded-xl bg-[#535C91]/25 border border-[#9290C3]/15 text-indigo-200"><item.icon className="w-4 h-4" /></span><div><p className="text-xs font-semibold text-white">{item.title}</p><p className="text-[11px] text-slate-400 mt-1">{item.text}</p></div></div>)}</div>
          </div>
        </div>
        <p className="relative text-[11px] text-[#9290C3] flex items-center gap-2"><MessageSquare className="w-3.5 h-3.5" />Built around your clients. Designed for your team.</p>
      </aside>
      <main className="min-h-0 overflow-y-auto overscroll-contain px-6 py-8 sm:px-10 sm:py-10 lg:px-12 flex flex-col">
        <div className="w-full max-w-md mx-auto my-auto shrink-0">
          <div className="lg:hidden flex items-center gap-2.5 mb-8"><BrandLogo className="w-10 h-10" /><span className="font-extrabold text-xl tracking-tight text-[#070F2B]">Cliently</span></div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#070F2B]">{title}</h1>
          <p className="text-sm text-slate-500 leading-relaxed mt-2 mb-7">{description}</p>
          {children}
          {footer && <div className="text-center text-xs text-slate-500 mt-7 pt-6 border-t border-slate-100">{footer}</div>}
        </div>
      </main>
    </div>
  </div>
);
