import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { UserRound, KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { ProfileModal } from '../../components/layout/ProfileModal.js';
import { ChangePasswordModal } from '../../components/layout/ChangePasswordModal.js';
import { Button } from '../../components/ui/Button.js';
import { cn, getFriendlyErrorMessage } from '../../lib/utils.js';

const tabs = [
  { id: 'profile', label: 'Profile Settings', icon: UserRound },
  { id: 'password', label: 'Change Password', icon: KeyRound },
  { id: 'signout', label: 'Sign Out', icon: LogOut },
] as const;

export const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<typeof tabs[number]['id']>('profile');
  const [isSigningOut, setIsSigningOut] = useState(false);
  const { logout } = useAuth();
  const { error } = useToast();
  const navigate = useNavigate();
  const signOut = async () => {
    setIsSigningOut(true);
    try { await logout(); navigate('/login', { replace: true }); }
    catch (err) { error(getFriendlyErrorMessage(err)); setIsSigningOut(false); }
  };
  return <div className="max-w-5xl mx-auto space-y-6">
    <div><h1 className="text-2xl font-bold text-slate-900">Account Settings</h1><p className="text-sm text-slate-500 mt-1">Manage your profile, password, and session.</p></div>
    <div role="tablist" aria-label="Account settings" className="flex gap-2 sm:gap-6 border-b border-slate-200 overflow-x-auto">
      {tabs.map(({ id, label, icon: Icon }, index) => <button key={id} id={`settings-tab-${id}`} type="button" role="tab"
        aria-selected={activeTab === id} aria-controls={`settings-panel-${id}`} tabIndex={activeTab === id ? 0 : -1}
        onClick={() => setActiveTab(id)} onKeyDown={event => {
          let next = index;
          if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
          else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
          else if (event.key === 'Home') next = 0;
          else if (event.key === 'End') next = tabs.length - 1;
          else return;
          event.preventDefault(); setActiveTab(tabs[next].id);
          document.getElementById(`settings-tab-${tabs[next].id}`)?.focus();
        }}
        className={cn('inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-2 py-4 text-sm font-semibold transition-colors', activeTab === id ? 'border-[#535C91] text-[#1B1A55]' : 'border-transparent text-slate-500 hover:text-slate-900')}>
        <Icon className="w-4 h-4" aria-hidden="true" />{label}
      </button>)}
    </div>
    <section role="tabpanel" id={`settings-panel-${activeTab}`} aria-labelledby={`settings-tab-${activeTab}`} tabIndex={0} className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
      {activeTab === 'profile' && <div className="max-w-2xl mx-auto"><ProfileModal isOpen embedded onClose={() => {}} /></div>}
      {activeTab === 'password' && <div className="max-w-lg mx-auto"><h2 className="text-lg font-bold text-slate-900 mb-2">Change Password</h2><p className="text-sm text-slate-500 mb-6">Enter your current password and choose a new password.</p><ChangePasswordModal isOpen embedded onClose={() => {}} /></div>}
      {activeTab === 'signout' && <div className="max-w-lg space-y-4"><h2 className="text-lg font-bold text-slate-900">Sign Out</h2><p className="text-sm text-slate-500">Sign out of your account on this device. You can sign in again at any time.</p><Button onClick={() => void signOut()} isLoading={isSigningOut} disabled={isSigningOut} leftIcon={<LogOut className="w-4 h-4" />}>Sign Out</Button></div>}
    </section>
  </div>;
};
