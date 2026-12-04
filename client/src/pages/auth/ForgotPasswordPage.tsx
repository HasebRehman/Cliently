import { AuthLayout } from './AuthLayout.js';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { api } from '../../lib/apiClient.js';
import { Input } from '../../components/ui/Input.js';
import { Button } from '../../components/ui/Button.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';
import { Mail, ArrowLeft, CheckCircle2, AlertCircle } from 'lucide-react';

const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().min(1, 'Email is required').email('Invalid email address'),
});

type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export const ForgotPasswordPage: React.FC = () => {
  const [formError, setFormError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  const onSubmit = async (data: ForgotPasswordFormData) => {
    try {
      setFormError(null);
      setIsSubmitting(true);
      await api.post('/auth/forgot-password', { email: data.email }, { skipAuth: true, skipOrgHeader: true });
      setIsSuccess(true);
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title={isSuccess ? 'Check your email.' : 'Forgot your password?'}
      description={isSuccess ? 'The next step is in your inbox.' : 'Enter your registered email address to request a password reset link.'}
      footer={!isSuccess && <Link to="/login" className="inline-flex items-center gap-2 font-bold text-[#535C91] hover:text-[#1B1A55] transition"><ArrowLeft className="w-3.5 h-3.5" />Back to Sign In</Link>}
    >
          {isSuccess ? (
            <div className="space-y-4 text-center">
              <div className="w-14 h-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <p className="text-xs text-slate-600 font-medium leading-relaxed">
                If an account exists with that email, a password reset link has been dispatched.
              </p>
              <p className="text-xs text-slate-600">
                Check your spam or junk folder. Use the email address registered with your account.
              </p>
              <div className="pt-2">
                <Link to="/login">
                  <Button variant="secondary" className="w-full py-3">
                    Return to Sign In
                  </Button>
                </Link>
              </div>
            </div>
          ) : (
            <>
              {formError && (
                <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-medium animate-in fade-in">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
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

                <div className="pt-2">
                  <Button
                    type="submit"
                    variant="primary"
                    className="w-full py-3"
                    size="md"
                    isLoading={isSubmitting}
                  >
                    Send Reset Link
                  </Button>
                </div>
              </form>


            </>
          )}
    </AuthLayout>
  );
};
