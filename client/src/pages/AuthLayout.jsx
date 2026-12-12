// Shared layout for the login and sign-up pages: the form on one side,
// and on wide screens a small live-looking conversation that shows what Relay does.
import { CheckCheck } from 'lucide-react';

export function Logo({ className = '' }) {
  return (
    <span className={`flex items-center gap-2 text-xl font-bold tracking-tight ${className}`}>
      <svg viewBox="0 0 32 32" className="size-8" aria-hidden="true">
        <rect width="32" height="32" rx="9" fill="#2F44FF" />
        <path d="M8 10.5A3.5 3.5 0 0 1 11.5 7h9A3.5 3.5 0 0 1 24 10.5v6a3.5 3.5 0 0 1-3.5 3.5H14l-4.6 3.8c-.6.5-1.4.1-1.4-.7z" fill="#fff" />
        <circle cx="12.5" cy="13.5" r="1.4" fill="#2F44FF" />
        <circle cx="16" cy="13.5" r="1.4" fill="#2F44FF" />
        <circle cx="19.5" cy="13.5" r="1.4" fill="#2F44FF" />
      </svg>
      Relay
    </span>
  );
}

function Bubble({ mine, children, time }) {
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[78%] rounded-2xl px-3.5 py-2 text-[15px] shadow-sm ${mine ? 'rounded-br-md bg-primary text-white' : 'rounded-bl-md bg-white text-foreground'}`}>
        {children}
        <span className={`mt-0.5 flex items-center justify-end gap-1 text-[11px] ${mine ? 'text-white/75' : 'text-muted-foreground'}`}>
          {time}
          {mine && <CheckCheck className="size-3.5" />}
        </span>
      </div>
    </div>
  );
}

export function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-full lg:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col justify-center bg-card px-6 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo />
          <h1 className="mt-10 text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="mt-1.5 text-muted-foreground">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          {footer && <p className="mt-6 text-[15px] text-muted-foreground">{footer}</p>}
        </div>
      </div>

      <div className="chat-backdrop hidden flex-col justify-center px-12 lg:flex" aria-hidden="true">
        <div className="mx-auto grid w-full max-w-md gap-3">
          <p className="mb-2 text-sm font-semibold text-muted-foreground">Goa Trip (3 members)</p>
          <Bubble time="9:41 AM">Train tickets are booked for Friday 🎉</Bubble>
          <Bubble mine time="9:42 AM">
            Perfect. Sharing the hotel photos now
          </Bubble>
          <div className="flex justify-end">
            <div className="h-36 w-56 rounded-2xl rounded-br-md bg-[linear-gradient(160deg,#9fd3e8_0%,#9fd3e8_55%,#e9d9b6_55%,#e9d9b6_100%)] shadow-sm" />
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <span className="inline-flex gap-1 rounded-2xl rounded-bl-md bg-white px-3 py-2.5 text-foreground shadow-sm">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </span>
            Meera is typing…
          </div>
        </div>
      </div>
    </div>
  );
}
