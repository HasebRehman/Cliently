import { AuthLayout } from './AuthLayout.js';
import { PasswordInput } from '../../components/ui/PasswordInput.js';
import React, { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Link } from 'react-router-dom';
import { api } from '../../lib/apiClient.js';
import { Input } from '../../components/ui/Input.js';
import { Button } from '../../components/ui/Button.js';
import { getFriendlyErrorMessage } from '../../lib/utils.js';
import { Mail, Lock, User, Building, AlertCircle, CheckCircle } from 'lucide-react';

const registerSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required').trim(),
    lastName: z.string().min(1, 'Last name is required').trim(),
    email: z.string().min(1, 'Email is required').email('Invalid email address').toLowerCase().trim(),
    orgName: z.string().min(2, 'Organization name must be at least 2 characters').trim(),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .regex(/[A-Z]/, 'Must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Must contain at least one digit'),
    confirmPassword: z.string().min(1, 'Please confirm your password'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

export const RegisterPage: React.FC = () => {
  const [formError, setFormError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
  });

  const onSubmit = async (data: RegisterFormData) => {
    try {
      setFormError(null);
      setIsSubmitting(true);
      await api.post('/auth/register', {
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        orgName: data.orgName,
        password: data.password,
      }, { skipAuth: true, skipOrgHeader: true });

      setIsSuccess(true);
    } catch (err) {
      setFormError(getFriendlyErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return <AuthLayout title="You are all set." description="Your account and workspace are ready.">
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50 p-5 flex gap-3 items-start"><CheckCircle className="w-6 h-6 text-emerald-600 shrink-0" /><div><h2 className="text-sm font-bold text-slate-800">Account created successfully</h2><p className="text-xs text-slate-600 mt-1 leading-relaxed">Sign in to welcome your team and start your first project.</p></div></div>
      <Link to="/login" className="mt-6 block"><Button variant="primary" className="w-full py-3">Continue to Sign In</Button></Link>
    </AuthLayout>;
  }
  return (
    <AuthLayout
      title="Create your workspace."
      description="A fresh start for better projects and happier clients."
      footer={<>Already have an account? <Link to="/login" className="font-bold text-[#535C91] hover:text-[#1B1A55]">Sign in</Link></>}
    >
          {formError && (
            <div className="mb-6 p-3.5 bg-rose-50 border border-rose-200 rounded-2xl flex items-start gap-3 text-rose-700 text-xs font-medium animate-in fade-in">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="First Name"
                required
                autoComplete="given-name"
                placeholder="Jane"
                leftAddon={<User className="w-4 h-4" />}
                error={errors.firstName?.message}
                {...register('firstName')}
              />
              <Input
                label="Last Name"
                required
                autoComplete="family-name"
                placeholder="Doe"
                leftAddon={<User className="w-4 h-4" />}
                error={errors.lastName?.message}
                {...register('lastName')}
              />
            </div>

            <Input
              type="email"
              label="Email Address"
              required
              autoComplete="email"
              placeholder="jane@agency.com"
              leftAddon={<Mail className="w-4 h-4" />}
              error={errors.email?.message}
              {...register('email')}
            />

            <Input
              label="Organization Name"
              required
              placeholder="Acme Studio"
              leftAddon={<Building className="w-4 h-4" />}
              error={errors.orgName?.message}
              {...register('orgName')}
            />

            <PasswordInput
              label="Password"
              required
              autoComplete="new-password"
              placeholder="Enter your password"
              leftAddon={<Lock className="w-4 h-4" />}
              helperText="At least 8 characters, with an uppercase letter, lowercase letter, and number."
              error={errors.password?.message}
              {...register('password')}
            />

            <PasswordInput
              label="Confirm Password"
              required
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
                Create Account
              </Button>
            </div>
          </form>
    </AuthLayout>
  );
};
