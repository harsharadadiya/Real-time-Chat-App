import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import Alert from '@mui/material/Alert';
import { FormField, PasswordInput } from '@/components/common/Feedback';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/AuthContext';
import { AuthLayout } from './AuthLayout';

// Same rules as the server (server/src/validators/schemas.js)
const schema = z
  .object({
    name: z.string().trim().min(2, 'Enter your name (at least 2 characters)').max(50),
    email: z.string().trim().min(1, 'Enter your email').email('Enter a valid email address'),
    password: z.string().min(8, 'At least 8 characters').regex(/[A-Za-z]/, 'Add at least one letter').regex(/\d/, 'Add at least one number').max(72),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { message: 'Passwords do not match', path: ['confirmPassword'] });

export default function RegisterPage() {
  const { register: signUp } = useAuth();
  const navigate = useNavigate();
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { name: '', email: '', password: '', confirmPassword: '' },
  });
  const { errors, isSubmitting } = formState;

  async function onSubmit({ name, email, password }) {
    try {
      await signUp({ name, email, password });
      navigate('/', { replace: true });
    } catch (error) {
      const fields = Object.entries(error.fieldErrors ?? {});
      fields.forEach(([field, message]) => setError(field, { message }));
      if (!fields.length) setError('root', { message: error.message });
    }
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="Chat one-to-one or in groups, live."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="grid gap-4" noValidate>
        {errors.root && <Alert severity="error">{errors.root.message}</Alert>}
        <FormField label="Your name" htmlFor="name" error={errors.name?.message} hint="This is how others see you">
          <Input id="name" autoComplete="name" autoFocus aria-invalid={!!errors.name} {...register('name')} />
        </FormField>
        <FormField label="Email" htmlFor="email" error={errors.email?.message}>
          <Input id="email" type="email" autoComplete="email" aria-invalid={!!errors.email} {...register('email')} />
        </FormField>
        <FormField label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number">
          <PasswordInput id="password" autoComplete="new-password" aria-invalid={!!errors.password} {...register('password')} />
        </FormField>
        <FormField label="Confirm password" htmlFor="confirmPassword" error={errors.confirmPassword?.message}>
          <PasswordInput id="confirmPassword" autoComplete="new-password" aria-invalid={!!errors.confirmPassword} {...register('confirmPassword')} />
        </FormField>
        <Button type="submit" size="lg" loading={isSubmitting} className="mt-2">
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
