// Small shadcn/ui pieces: Label, Separator, Toaster
import { Label as LabelPrimitive, Separator as SeparatorPrimitive } from 'radix-ui';
import { Toaster as Sonner } from 'sonner';
import { cn } from '@/lib/utils';

export function Label({ className, ...props }) {
  return <LabelPrimitive.Root className={cn('flex items-center gap-2 text-sm font-semibold leading-none select-none', className)} {...props} />;
}

export function Separator({ className, orientation = 'horizontal', ...props }) {
  return (
    <SeparatorPrimitive.Root
      decorative
      orientation={orientation}
      className={cn('shrink-0 bg-border', orientation === 'horizontal' ? 'h-px w-full' : 'h-full w-px', className)}
      {...props}
    />
  );
}

export function Toaster() {
  return <Sonner position="top-center" offset={72} mobileOffset={68} richColors closeButton toastOptions={{ style: { fontFamily: "'Instrument Sans', sans-serif", borderRadius: '12px' } }} />;
}
