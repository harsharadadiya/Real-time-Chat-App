// Loading spinners, empty states and form helpers used across the app.
import { useState } from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import { Eye, EyeOff } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/misc';
import { cn } from '@/lib/utils';

export function FullPageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-muted-foreground" role="status">
      <CircularProgress size={32} />
      <span className="text-sm">{label}</span>
    </div>
  );
}

export function FormField({ label, htmlFor, error, hint, className, children }) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? (
        <p className="text-sm font-medium text-destructive" role="alert">
          {error}
        </p>
      ) : (
        hint && <p className="text-[13px] text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

export function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input type={visible ? 'text' : 'password'} className="pr-10" {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-1 text-muted-foreground hover:text-foreground"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}
