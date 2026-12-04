import { BrandLogo } from '../ui/BrandLogo.js';
import React from 'react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.js';
import { useChatContext } from '../../contexts/ChatContext.js';
import {
  LayoutDashboard,
  Users,
  UserCheck,
  FolderKanban,
  CheckSquare,
  FileText,
  Video,
  MessageSquare,
  Settings,
  X,
  ShieldCheck,
  Bell,
} from 'lucide-react';
import { cn } from '../../lib/utils.js';

export interface SidebarProps {
  isOpen: boolean;
  isCollapsed?: boolean;
  onClose: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, isCollapsed = false, onClose }) => {
  const { currentRole } = useAuth();
  const { unreadCount } = useChatContext();

  const navItems = [
    { name: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
    ...(currentRole === 'OWNER'
      ? [{ name: 'Clients', path: '/clients', icon: Users }]
      : []),
    ...(currentRole !== 'CLIENT'
      ? [{ name: 'Team', path: '/team', icon: UserCheck }]
      : []),
    { name: 'Projects', path: '/projects', icon: FolderKanban },
    ...(currentRole !== 'CLIENT'
      ? [{ name: 'Tasks', path: '/tasks', icon: CheckSquare }]
      : []),
    ...(currentRole === 'CLIENT'
      ? [{ name: 'Invoices', path: '/invoices', icon: FileText }]
      : []),
    { name: 'Meetings', path: '/meetings', icon: Video },
    { name: 'Messages', path: '/chat', icon: MessageSquare },
    ...(currentRole === 'OWNER'
      ? [{ name: 'Invoices', path: '/invoices', icon: FileText }]
      : []),
    { name: 'Notifications', path: '/notifications', icon: Bell },
    ...(currentRole === 'OWNER'
      ? [{ name: 'Settings', path: '/settings', icon: Settings }]
      : []),
  ];

  return (
    <>
      {/* Mobile Backdrop */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm md:hidden animate-in fade-in"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Container - Brand Theme (#070F2B primary, #1B1A55 secondary, #535C91 accent) */}
      <aside
        id="app-sidebar"
        aria-label="Main navigation"
        className={cn(
          'fixed md:sticky md:top-0 md:h-screen shrink-0 inset-y-0 left-0 z-50 w-64 bg-[#070F2B] border-r border-[#1B1A55] flex flex-col transition-[width,transform] duration-200 ease-in-out motion-reduce:transition-none md:translate-x-0 shadow-2xl',
          isOpen ? 'translate-x-0' : '-translate-x-full',
          isCollapsed ? 'md:w-20' : 'md:w-64'
        )}
      >
        {/* Brand Header */}
        <div className={cn('h-16 px-6 flex items-center justify-between border-b border-[#1B1A55] shrink-0', isCollapsed && 'md:px-5')}>
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandLogo className="h-10 w-10 shrink-0" />
            <div className={cn(isCollapsed && 'md:hidden')}>
              <span className="block text-[22px] font-extrabold leading-none tracking-[-0.04em] text-white font-heading">Cliently<span className="text-[#9290C3]">.</span></span>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation sidebar"
            className="md:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1B1A55] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 px-3 py-4 space-y-1.5 overflow-y-auto no-scrollbar">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isMessageItem = item.path === '/chat';
            return (
              <NavLink
                key={item.path}
                to={item.path}
                title={item.name}
                aria-label={item.name}
                onClick={() => onClose()}
                className={({ isActive }) =>
                  cn(
                    'relative flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-semibold transition-all duration-200 ease-out group font-heading active:scale-[0.98] select-none',
                    isCollapsed && 'md:justify-center md:px-2.5',
                    isActive
                      ? 'bg-gradient-to-r from-[#1B1A55] to-[#24236e] text-white border border-[#535C91]/80 shadow-lg shadow-[#070F2B]/70'
                      : 'text-slate-300 hover:text-white hover:bg-[#1B1A55]/60 hover:border hover:border-[#535C91]/30 border border-transparent'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Active Glowing Left Pill Indicator */}
                    {isActive && (
                      <span className="absolute left-0 inset-y-1.5 w-1 rounded-r-full bg-[#9290C3] shadow-[0_0_8px_rgba(146,144,195,0.8)]" />
                    )}

                    <div className="flex items-center gap-3 transition-transform duration-200 group-hover:translate-x-0.5">
                      <Icon
                        className={cn(
                          'w-4 h-4 shrink-0 transition-all duration-200 group-hover:scale-110',
                          isActive ? 'text-[#9290C3]' : 'text-slate-400 group-hover:text-white'
                        )}
                      />
                      <span className={cn(isCollapsed && 'md:hidden')}>{item.name}</span>
                    </div>

                    {isMessageItem && unreadCount > 0 && (
                      <span
                        className={cn('inline-flex items-center justify-center px-2 py-0.5 text-xs font-black rounded-full bg-orange-500 text-white min-w-[20px] shadow-sm animate-pulse', isCollapsed && 'md:absolute md:-top-1 md:-right-1 md:text-[9px] md:px-1')}
                        title={`${unreadCount} unread message${unreadCount > 1 ? 's' : ''}`}
                      >
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Current workspace role */}
        <div className={cn('p-4 border-t border-white/5 shrink-0', isCollapsed && 'md:hidden')}>
          <div aria-label={`Current role: ${currentRole || 'CLIENT'}`} className="flex items-center justify-center gap-2.5 rounded-xl border border-[#535C91]/30 bg-[#1B1A55]/40 px-4 py-3 text-xs font-semibold text-indigo-200">
            <ShieldCheck className="h-4 w-4 text-[#9290C3]" aria-hidden="true" />
            <span>{currentRole ? currentRole.charAt(0) + currentRole.slice(1).toLowerCase() : 'Client'}</span>
          </div>
        </div>
      </aside>
    </>
  );
};
