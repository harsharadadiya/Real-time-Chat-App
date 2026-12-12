// Letter avatars with an optional green "online" dot.
import { Users } from 'lucide-react';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

const SIZES = { xs: 'size-7 text-[11px]', sm: 'size-9 text-xs', md: 'size-11 text-sm', lg: 'size-16 text-xl', xl: 'size-24 text-3xl' };
const DOT = { xs: 'size-2.5', sm: 'size-3', md: 'size-3.5', lg: 'size-4', xl: 'size-5' };

export function UserAvatar({ name, color = '#646b7e', size = 'md', online, className }) {
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span className={cn('flex items-center justify-center rounded-full font-semibold text-white select-none', SIZES[size])} style={{ backgroundColor: color }} aria-hidden="true">
        {initials(name)}
      </span>
      {online && (
        <span className={cn('absolute right-0 bottom-0 rounded-full bg-online ring-2 ring-card', DOT[size])}>
          <span className="sr-only">online</span>
        </span>
      )}
    </span>
  );
}

export function GroupAvatar({ color, size = 'md', className }) {
  return (
    <span className={cn('flex shrink-0 items-center justify-center rounded-full text-white', SIZES[size], className)} style={{ backgroundColor: color }} aria-hidden="true">
      <Users className="size-[45%]" />
    </span>
  );
}
