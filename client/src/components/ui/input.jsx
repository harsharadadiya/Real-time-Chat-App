// shadcn/ui Input and Textarea
import { cn } from '@/lib/utils';

const fieldBase =
  'w-full min-w-0 rounded-lg border border-input bg-card px-3 text-[15px] outline-none transition-[color,box-shadow] placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-destructive/15';

export function Input({ className, type, ...props }) {
  return <input type={type} className={cn('flex h-10 py-2', fieldBase, className)} {...props} />;
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn('flex min-h-20 py-2', fieldBase, className)} {...props} />;
}
