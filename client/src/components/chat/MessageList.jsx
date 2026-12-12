// The message history: date dividers, grouped bubbles, images, "Seen", typing bubble,
// and loading older messages when you scroll to the top (pagination).
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import CircularProgress from '@mui/material/CircularProgress';
import { AlertCircle, ArrowDown, Check, CheckCheck, Clock, RotateCcw, Trash2 } from 'lucide-react';
import { UserAvatar } from '@/components/common/Avatar';
import { useChat } from '@/context/ChatContext';
import { dayLabel, messageTime } from '@/lib/format';
import { imageUrl } from '@/lib/images';
import { cn } from '@/lib/utils';

const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const senderId = (m) => (m.sender && typeof m.sender === 'object' ? m.sender._id : m.sender);
/** Messages from the same person within 5 minutes are grouped together */
const groupedWith = (prev, m) =>
  prev && prev.type !== 'system' && m.type !== 'system' && senderId(prev) === senderId(m) && sameDay(prev.createdAt, m.createdAt) && new Date(m.createdAt) - new Date(prev.createdAt) < 5 * 60 * 1000;

function DayDivider({ date }) {
  return (
    <div className="my-3 flex justify-center" role="separator">
      <span className="rounded-full bg-card/90 px-3 py-1 text-xs font-semibold text-muted-foreground shadow-sm">{dayLabel(date)}</span>
    </div>
  );
}

function SystemMessage({ message }) {
  return (
    <div className="my-2 flex justify-center px-6">
      <span className="rounded-full bg-secondary/80 px-3 py-1 text-center text-xs text-muted-foreground">{message.text}</span>
    </div>
  );
}

/** Tick marks on my own messages: sending → sent → seen */
function Status({ message, seen }) {
  if (message.status === 'sending') return <Clock className="size-3.5" aria-label="Sending" />;
  if (seen) return <CheckCheck className="size-3.5 text-[#9cf0c4]" aria-label="Seen" />;
  return <Check className="size-3.5" aria-label="Sent" />;
}

function ImageContent({ message, onOpenImage }) {
  const { image } = message;
  const ratio = image?.width && image?.height ? image.width / image.height : 4 / 3;
  const src = message.localPreview || imageUrl(image?.url, 800);
  return (
    <button
      type="button"
      onClick={() => !message.pending && onOpenImage({ url: image.url, caption: message.text })}
      className="relative block w-[min(280px,64vw)] cursor-zoom-in overflow-hidden rounded-xl bg-black/10"
      style={{ aspectRatio: String(Math.min(Math.max(ratio, 0.6), 2)) }}
      aria-label="Open photo"
    >
      <img src={src} alt={message.text || 'Shared photo'} className="size-full object-cover" loading="lazy" />
      {message.status === 'sending' && (
        <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
          <CircularProgress variant={message.progress ? 'determinate' : 'indeterminate'} value={message.progress ?? 0} size={36} sx={{ color: '#fff' }} />
        </span>
      )}
    </button>
  );
}

function Bubble({ message, mine, isGroup, showSender, seen, onOpenImage, onRetry, onDiscard }) {
  const failed = message.status === 'failed';
  return (
    <div className={cn('flex flex-col', mine ? 'items-end' : 'items-start')}>
      <div
        className={cn(
          'relative max-w-[min(78%,560px)] rounded-2xl text-[15px] leading-snug shadow-[0_1px_1px_rgb(22_25_37/0.08)]',
          message.type === 'image' ? 'p-1' : 'px-3.5 py-2',
          mine ? 'bg-primary text-primary-foreground' : 'bg-card text-card-foreground',
          showSender && (mine ? 'rounded-br-md' : 'rounded-bl-md'),
          failed && 'opacity-70'
        )}
      >
        {isGroup && !mine && showSender && <p className="mb-0.5 text-[13px] font-semibold" style={{ color: message.sender?.avatarColor }}>{message.sender?.name ?? 'Deleted user'}</p>}
        {message.type === 'image' && <ImageContent message={message} onOpenImage={onOpenImage} />}
        {message.text && <p className={cn('break-words whitespace-pre-wrap', message.type === 'image' && 'px-2.5 pt-1.5 pb-0.5')}>{message.text}</p>}
        <span className={cn('mt-0.5 flex items-center justify-end gap-1 text-[11px] tabular select-none', message.type === 'image' && 'px-2 pb-1', mine ? 'text-white/75' : 'text-muted-foreground')}>
          {messageTime(message.createdAt)}
          {mine && !failed && <Status message={message} seen={seen} />}
        </span>
      </div>
      {failed && (
        <div className="mt-1 flex items-center gap-2 text-xs text-destructive" role="alert">
          <AlertCircle className="size-3.5" /> {message.error || 'Not sent'}
          <button onClick={onRetry} className="flex cursor-pointer items-center gap-1 font-semibold underline">
            <RotateCcw className="size-3" /> Retry
          </button>
          <button onClick={onDiscard} className="flex cursor-pointer items-center gap-1 text-muted-foreground underline">
            <Trash2 className="size-3" /> Remove
          </button>
        </div>
      )}
    </div>
  );
}

export function TypingBubble({ names, isGroup }) {
  if (!names.length) return null;
  return (
    <div className="flex items-end gap-2 pt-2" aria-live="polite">
      <span className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-card px-3.5 py-3 text-muted-foreground shadow-[0_1px_1px_rgb(22_25_37/0.08)]">
        <span className="typing-dot" />
        <span className="typing-dot" />
        <span className="typing-dot" />
      </span>
      {isGroup && <span className="pb-1 text-xs text-muted-foreground">{names.map((n) => n.split(' ')[0]).join(', ')}</span>}
    </div>
  );
}

export function MessageList({ conversation, myId, onOpenImage }) {
  const { messages, typing, loadOlder, loadMessages, retryMessage, discardMessage } = useChat();
  const thread = messages[conversation._id];
  const items = thread?.items ?? [];
  const typingNames = Object.entries(typing[conversation._id] ?? {})
    .filter(([id]) => id !== myId)
    .map(([, name]) => name);

  const scrollRef = useRef(null);
  const topRef = useRef(null);
  const atBottomRef = useRef(true);
  const prevHeightRef = useRef(null);
  const lastIdRef = useRef(null);
  const [showJump, setShowJump] = useState(false);

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // First load of a chat: jump to the newest message
  useLayoutEffect(() => {
    atBottomRef.current = true;
    lastIdRef.current = null;
    setShowJump(false);
  }, [conversation._id]);

  // New items: stay at the bottom if we were there; keep position when older messages are added on top
  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (prevHeightRef.current !== null) {
      el.scrollTop += el.scrollHeight - prevHeightRef.current; // older page added above
      prevHeightRef.current = null;
      return;
    }
    const last = items.at(-1);
    const newLast = last && last._id !== lastIdRef.current;
    lastIdRef.current = last?._id ?? null;
    if (atBottomRef.current || (newLast && senderId(last) === myId)) scrollToBottom();
    else if (newLast) setShowJump(true);
  }, [items, myId, scrollToBottom]);

  useLayoutEffect(() => {
    if (typingNames.length && atBottomRef.current) scrollToBottom(true);
  }, [typingNames.length, scrollToBottom]);

  // Load older messages when the top comes into view
  useEffect(() => {
    const el = topRef.current;
    if (!el || !thread?.hasMore) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && thread?.loaded && !thread.loadingOlder) {
          prevHeightRef.current = scrollRef.current?.scrollHeight ?? null;
          loadOlder(conversation._id);
        }
      },
      { root: scrollRef.current, rootMargin: '200px 0px 0px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [conversation._id, thread?.hasMore, thread?.loaded, thread?.loadingOlder, loadOlder]);

  function onScroll() {
    const el = scrollRef.current;
    const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    atBottomRef.current = nearBottom;
    if (nearBottom) setShowJump(false);
  }

  // "Seen": everyone else has opened the chat after this message was sent
  const others = conversation.members.map((m) => m._id ?? m).filter((id) => id !== myId);
  const seenBy = (message) => others.length > 0 && others.every((id) => conversation.lastRead?.[id] && new Date(conversation.lastRead[id]) >= new Date(message.createdAt));

  return (
    <div className="relative min-h-0 flex-1">
      <div ref={scrollRef} onScroll={onScroll} className="chat-backdrop h-full overflow-y-auto px-3 py-3 sm:px-6" aria-live="polite" aria-relevant="additions">
        <div className="mx-auto flex max-w-3xl flex-col">
          <div ref={topRef} className="h-px" />
          {thread?.loadingOlder && (
            <div className="flex justify-center py-3">
              <CircularProgress size={22} />
            </div>
          )}
          {thread?.loaded && !thread.hasMore && items.length > 0 && <p className="py-3 text-center text-xs text-muted-foreground">This is the start of your conversation.</p>}

          {!thread?.loaded && thread?.loading && (
            <div className="flex justify-center py-16">
              <CircularProgress size={30} />
            </div>
          )}
          {thread?.error && !thread.loaded && (
            <div className="mx-auto my-10 max-w-sm rounded-xl bg-card p-4 text-center text-sm shadow-sm">
              <p className="font-semibold">Could not load messages</p>
              <p className="mt-1 text-muted-foreground">{thread.error}</p>
              <button className="mt-3 cursor-pointer font-semibold text-primary underline" onClick={() => loadMessages(conversation._id)}>
                Try again
              </button>
            </div>
          )}
          {thread?.loaded && items.length === 0 && (
            <div className="mx-auto my-16 max-w-xs rounded-2xl bg-card p-5 text-center shadow-sm">
              <p className="text-3xl" aria-hidden="true">👋</p>
              <p className="mt-2 font-semibold">No messages yet</p>
              <p className="mt-1 text-sm text-muted-foreground">Send the first message to start the conversation.</p>
            </div>
          )}

          {items.map((message, index) => {
            const prev = items[index - 1];
            const newDay = !prev || !sameDay(prev.createdAt, message.createdAt);
            const grouped = !newDay && groupedWith(prev, message);
            const mine = senderId(message) === myId;
            const next = items[index + 1];
            const lastInGroup = !next || !groupedWith(message, next) || !sameDay(message.createdAt, next.createdAt);
            return (
              <Fragment key={message.clientId ?? message._id}>
                {newDay && <DayDivider date={message.createdAt} />}
                {message.type === 'system' ? (
                  <SystemMessage message={message} />
                ) : (
                  <div className={cn('flex items-end gap-2', grouped ? 'mt-0.5' : 'mt-2.5', mine && 'justify-end')}>
                    {conversation.isGroup && !mine && (
                      <span className="w-7 shrink-0">{lastInGroup && <UserAvatar name={message.sender?.name} color={message.sender?.avatarColor} size="xs" />}</span>
                    )}
                    <div className="min-w-0 flex-1">
                      <Bubble
                        message={message}
                        mine={mine}
                        isGroup={conversation.isGroup}
                        showSender={!grouped}
                        seen={mine && !message.pending && seenBy(message)}
                        onOpenImage={onOpenImage}
                        onRetry={() => retryMessage(conversation._id, message)}
                        onDiscard={() => discardMessage(conversation._id, message.clientId)}
                      />
                    </div>
                  </div>
                )}
              </Fragment>
            );
          })}
          <TypingBubble names={typingNames} isGroup={conversation.isGroup} />
        </div>
      </div>

      {showJump && (
        <button
          onClick={() => {
            scrollToBottom(true);
            setShowJump(false);
          }}
          className="absolute bottom-4 left-1/2 flex -translate-x-1/2 cursor-pointer items-center gap-1.5 rounded-full bg-foreground px-4 py-2 text-sm font-semibold text-background shadow-lg"
        >
          <ArrowDown className="size-4" /> New messages
        </button>
      )}
    </div>
  );
}
