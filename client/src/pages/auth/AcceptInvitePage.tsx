import { AuthLayout } from './AuthLayout.js';
import { PasswordInput } from '../../components/ui/PasswordInput.js';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useSearchParams, Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../lib/apiClient.js';
import { useAuth } from '../../contexts/AuthContext.js';
import { useToast } from '../../contexts/ToastContext.js';
import { Input } from '../../components/ui/Input.js';
import { Button } from '../../components/ui/Button.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';
import { Lock, User, AlertCircle, Building2, ArrowRight } from 'lucide-react';

const acceptInviteSchema = z
  .object({
    firstName: z.string().trim().optional(),
    lastName: z.string().trim().optional(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Must contain at least one digit')
      .optional()
      .or(z.literal('')),
    confirmPassword: z.string().optional().or(z.literal('')),
  })
  .refine(
    (data) => {
      if (data.password && data.password.length > 0) {
        return data.password === data.confirmPassword;
      }
      return true;
    },
    {
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    }
  );

type AcceptInviteFormData = z.infer<typeof acceptInviteSchema>;

interface InviteDetails {
  email: string;
  role: string;
  organizationName: string;
  organizationLogo?: string | null;
  expiresAt: string;
  hasAccount: boolean;
}

export const AcceptInvitePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token');
  const { isAuthenticated, refreshUserData } = useAuth();
  const { success } = useToast();
  const navigate = useNavigate();

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch and validate invite token details
  const {
    data: inviteData,
    isLoading,
    error: inviteError,
  } = useQuery<InviteDetails>({
    queryKey: ['invite-details', token],
    queryFn: async () => {
      if (!token) throw new Error('Invite token is missing from the URL.');
      const data = await api.get<InviteDetails>(`/invites/details?token=${encodeURIComponent(token)}`, {
        skipOrgHeader: true,
      });
      return data;
    },
    enabled: !!token,
    retry: false,
  });

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<AcceptInviteFormData>({
    resolver: zodResolver(acceptInviteSchema),
  });

  const onAccept = async (data: AcceptInviteFormData) => {
    if (!token) {
      setFormError('Invite token is missing from the URL.');
      return;
    }

    try {
      setFormError(null);
      setIsSubmitting(true);

      const payload: Record<string, any> = { token };
      if (!isAuthenticated && !inviteData?.hasAccount) {
        if (!data.password) {
          setFormError('Please choose a password to complete registration.');
          setIsSubmitting(false);
          return;
        }
        payload.password = data.password;
        payload.firstName = data.firstName;
        payload.lastName = data.lastName;
      }

      const accepted = await api.post<{ organizationId: string }>('/invites/accept', payload, { skipOrgHeader: true });

      success('Invitation accepted successfully!');
      if (isAuthenticated) {
        await refreshUserData(accepted.organizationId);
        navigate('/dashboard', { replace: true });
      } else {
        navigate(`/login?email=${encodeURIComponent(inviteData?.email || '')}&organizationId=${encodeURIComponent(accepted.organizationId)}`);
      }
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };


  if (!token) {
    return <AuthLayout title="Invalid invitation link." description="This link is missing its invitation token.">
      <div className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-sm text-rose-700 flex gap-3"><AlertCircle className="w-5 h-5 shrink-0" />Ask the workspace owner for a new invitation.</div>
      <Link to="/login" className="block mt-6"><Button className="w-full py-3">Go to Sign In</Button></Link>
    </AuthLayout>;
  }
  if (isLoading) {
    return <AuthLayout title="Your invitation is on its way." description="Checking your invitation details...">
      <div role="status" className="flex items-center gap-3 text-sm text-slate-500"><span className="w-5 h-5 border-2 border-[#535C91] border-t-transparent rounded-full animate-spin" />Verifying invitation link...</div>
    </AuthLayout>;
  }
  if (inviteError) {
    const message = getFriendlyErrorMessage(inviteError);
    return <AuthLayout title="Invitation unavailable." description="This invitation may have expired or already been used.">
      <div role="alert" className="rounded-xl border border-rose-100 bg-rose-50 p-4 text-xs leading-relaxed text-rose-700">{message.includes('inactive') || message.includes('invalid') ? 'Open the most recent invitation email, or ask the workspace owner for a new link.' : message}</div>
      <Link to="/login" className="block mt-6"><Button className="w-full py-3">Sign In to Account</Button></Link>
    </AuthLayout>;
  }
  return (
    <AuthLayout title={`Join ${inviteData?.organizationName || 'your workspace'}.`} description={`You have been invited as ${inviteData?.email || 'a team member'}.`}>
          {formError && (
            <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-medium animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <div className="mb-6 p-4 bg-indigo-50/60 border border-indigo-100 rounded-2xl flex items-center gap-3">
            <Building2 className="w-5 h-5 text-[#535C91] shrink-0" />
            <div className="text-xs text-slate-700">
              <div className="font-bold text-slate-900">{inviteData?.organizationName}</div>
              <div className="text-slate-500 text-[11px] font-medium">Role: {inviteData?.role}</div>
            </div>
          </div>

          {isAuthenticated ? (
            <div className="space-y-4 text-center">
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                You are currently signed in. Click below to accept the invitation and add this organization to your account.
              </p>
              <Button
                variant="primary"
                className="w-full py-3"
                size="md"
                onClick={handleSubmit(onAccept)}
                isLoading={isSubmitting}
              >
                Accept & Join Organization
              </Button>
            </div>
          ) : inviteData?.hasAccount ? (
            <div className="space-y-4 text-center">
              <div className="p-3 bg-slate-50 rounded-2xl border border-slate-200 text-xs text-slate-700 font-medium">
                An account with <strong className="text-slate-900">{inviteData?.email}</strong> already exists. Sign in with your password to accept this invitation.
              </div>
              <Link to={`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`}>
                <Button variant="primary" className="w-full inline-flex items-center justify-center gap-2">
                  <span>Sign In to Accept</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit(onAccept)} className="space-y-4">
              <div className="text-xs text-slate-500 font-medium mb-2">
                Choose a password to set up your account and join the portal.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Input
                  label="First Name"
                  placeholder="Jane"
                  leftAddon={<User className="w-4 h-4" />}
                  error={errors.firstName?.message}
                  {...register('firstName')}
                />
                <Input
                  label="Last Name"
                  placeholder="Doe"
                  leftAddon={<User className="w-4 h-4" />}
                  error={errors.lastName?.message}
                  {...register('lastName')}
                />
              </div>

              <PasswordInput
                label="Set Password"
                autoComplete="new-password"
                placeholder="Enter your password"
                leftAddon={<Lock className="w-4 h-4" />}
                helperText="Min 8 chars, uppercase, lowercase, digit"
                error={errors.password?.message}
                {...register('password')}
              />

              <PasswordInput
                label="Confirm Password"
                autoComplete="new-password"
                placeholder="Re-enter your password"
                leftAddon={<Lock className="w-4 h-4" />}
                error={errors.confirmPassword?.message}
                {...register('confirmPassword')}
              />

              <div className="pt-2">
                <Button
                  type="submit"
                  variant="primary"
                  className="w-full py-3"
                  size="md"
                  isLoading={isSubmitting}
                >
                  Accept & Create Account
                </Button>
              </div>

              <div className="text-center pt-2 text-xs text-slate-500 font-medium">
                Already have an account?{' '}
                <Link
                  to={`/login?redirect=${encodeURIComponent(`/accept-invite?token=${token}`)}`}
                  className="text-[#535C91] hover:text-[#1B1A55] font-bold underline"
                >
                  Sign in
                </Link>
              </div>
            </form>
          )}
    </AuthLayout>
  );
};
