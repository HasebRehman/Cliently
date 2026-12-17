import React, { useState, useLayoutEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Sidebar } from './Sidebar.js';
import { TopNav } from './TopNav.js';
import { ToastContainer } from '../ui/Toast.js';
import { cn } from '../../lib/utils.js';
import { PageErrorBoundary } from '../ui/PageErrorBoundary.js';

export const AppLayout: React.FC = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const toggleSidebar = () => {
    if (window.matchMedia('(min-width: 768px)').matches) {
      setIsSidebarCollapsed(value => !value);
    } else {
      setIsSidebarOpen(value => !value);
    }
  };
  const location = useLocation();
  const isChat = location.pathname.startsWith('/chat');

  // Start each destination page at the top before its first paint.
  // Task deep links can then smoothly scroll to their selected row.
  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
  }, [location.pathname]);

  return (
    <div
      className={cn(
        'bg-slate-50 text-slate-900 flex flex-col md:flex-row antialiased font-sans selection:bg-blue-600 selection:text-white',
        isChat ? 'h-screen overflow-hidden' : 'min-h-screen'
      )}
    >
      {/* Responsive Sidebar */}
      <Sidebar isCollapsed={isSidebarCollapsed} isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      {/* Main Content Area */}
      <div
        className={cn(
          'flex-1 flex flex-col min-w-0',
          isChat ? 'h-screen overflow-hidden' : 'min-h-screen'
        )}
      >
        <TopNav onToggleSidebar={toggleSidebar} isSidebarCollapsed={isSidebarCollapsed} isMobileSidebarOpen={isSidebarOpen} />

        <main
          key={location.pathname}
          className={cn(
            'w-full mx-auto page-transition',
            isChat
              ? 'flex-1 p-3 sm:p-4 lg:p-5 max-w-7xl h-[calc(100vh-4rem)] overflow-hidden flex flex-col'
              : 'flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl'
          )}
        >
          <PageErrorBoundary key={location.pathname}><Outlet /></PageErrorBoundary>
        </main>
      </div>

      <ToastContainer />
    </div>
  );
};
