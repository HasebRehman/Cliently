import { api } from '../../lib/apiClient.js';
import { AuthLayout } from './AuthLayout.js';
import { PasswordInput } from '../../components/ui/PasswordInput.js';
import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Input } from '../../components/ui/Input.js';
import { Button } from '../../components/ui/Button.js';
import { validateRedirectUrl } from '../../lib/security.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';
import { LogIn, Lock, Mail, AlertCircle, CheckCircle2 } from 'lucide-react';

const loginSchema = z.object({
  email: z.string().min(1, 'Email is required').email('Invalid email address').toLowerCase().trim(),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormData = z.infer<typeof loginSchema>;

export const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // CRITICAL SECURITY REQUIREMENT: Validate ?redirect= against Open Redirects
  const redirectParam = searchParams.get('redirect');
  const safeRedirectUrl = validateRedirectUrl(redirectParam, '/dashboard');
  const isRevoked = searchParams.get('revoked') === 'true';
  const revocationReason = searchParams.get('reason');
  const [showRevocationNotice, setShowRevocationNotice] = useState(isRevoked);
  const [noticeToken, setNoticeToken] = useState(() => {
    try { return localStorage.getItem('cliently:access-notice'); } catch { return null; }
  });
  const [accessStatus, setAccessStatus] = useState<string | null>(null);
  useEffect(() => {
    if (!noticeToken) return;
    let active = true;
    const check = async () => {
      try {
        const result = await api.post<{ status: string }>('/auth/access-notice', { token: noticeToken }, { skipAuth: true, skipOrgHeader: true });
        if (active) { setAccessStatus(result.status); setShowRevocationNotice(true); }
      } catch (error: any) {
        if (active && error.status === 400) {
          try { localStorage.removeItem('cliently:access-notice'); } catch { /* Storage unavailable. */ }
          setNoticeToken(null); setAccessStatus(null); setShowRevocationNotice(false);
        }
      }
    };
    void check();
    const timer = window.setInterval(check, 30000);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [noticeToken]);


  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (data: LoginFormData) => {
    try {
      setFormError(null);
      setShowRevocationNotice(false);
      setIsSubmitting(true);
      await login(data.email, data.password, searchParams.get('organizationId') || undefined);
      try { localStorage.removeItem('cliently:access-notice'); } catch { /* Storage unavailable. */ }
      setNoticeToken(null);
      success('Logged in successfully');
      navigate(safeRedirectUrl, { replace: true });
    } catch (err: any) {
      if (err.code === 'CLIENT_ARCHIVED' && err.details?.accessNoticeToken) {
        try { localStorage.setItem('cliently:access-notice', err.details.accessNoticeToken); } catch { /* Storage unavailable. */ }
        setNoticeToken(err.details.accessNoticeToken); setAccessStatus('ARCHIVED'); setShowRevocationNotice(true);
      }
      const msg = getFriendlyErrorMessage(err);
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Welcome back."
      description="Sign in to stay connected with your clients and your work."
      footer={<>New to Cliently? <Link to="/register" className="font-bold text-[#535C91] hover:text-[#1B1A55]">Create an account</Link></>}
    >
          {showRevocationNotice && (
            <div role="status" className={`mb-6 p-3.5 border rounded-2xl flex items-start gap-3 text-xs font-medium ${accessStatus === 'ACTIVE' ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-orange-50 border-orange-200 text-orange-800'}`}>
              {accessStatus === 'ACTIVE' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{accessStatus === 'ACTIVE' ? 'Your access has been restored. You can now sign in to your account.' : accessStatus === 'ARCHIVED' ? 'Your client access is archived by the organization owner. You cannot access this workspace until it is reactivated.' : revocationReason || 'Your account access has been removed by the organization owner.'}</span>
            </div>
          )}

          {formError && (
            <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-medium animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <Input
              type="email"
              label="Email Address"
              required
              autoComplete="email"
              placeholder="you@company.com"
              leftAddon={<Mail className="w-4 h-4" />}
              error={errors.email?.message}
              {...register('email')}
            />

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="login-password" className="block text-xs font-bold text-slate-800">Password <span className="text-rose-500">*</span></label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-bold text-[#535C91] hover:text-[#1B1A55] transition"
                >
                  Forgot password?
                </Link>
              </div>
              <PasswordInput
                id="login-password"
                required
                autoComplete="current-password"
                placeholder="Enter your password"
                leftAddon={<Lock className="w-4 h-4" />}
                error={errors.password?.message}
                {...register('password')}
              />
            </div>

            <div className="pt-2">
              <Button
                type="submit"
                variant="primary"
                className="w-full py-3"
                size="md"
                isLoading={isSubmitting}
                leftIcon={<LogIn className="w-4 h-4" />}
              >
                Sign In
              </Button>
            </div>
          </form>
    </AuthLayout>
  );
};
