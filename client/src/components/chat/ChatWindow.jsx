// Right column: header (name, online / last seen / typing), message list and composer.
import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ImagePlus, Info } from 'lucide-react';
import { toast } from 'sonner';
import { GroupAvatar, UserAvatar } from '@/components/common/Avatar';
import { Button } from '@/components/ui/button';
import { useChat } from '@/context/ChatContext';
import { useSocket } from '@/context/SocketContext';
import { conversationTitle, groupColor, otherMember, typingText } from '@/lib/conversation';
import { lastSeenLabel } from '@/lib/format';
import { cn } from '@/lib/utils';
import { checkImage, Composer } from './Composer';
import { ImageViewer } from './Dialogs';
import { GroupInfoDrawer } from './GroupInfoDrawer';
import { MessageList } from './MessageList';

function Subtitle({ conversation, myId }) {
  const { typing } = useChat();
  const { isOnline, lastSeen } = useSocket();
  const typingLine = typingText(typing[conversation._id], conversation.isGroup);
  if (typingLine) return <span className="font-medium text-primary">{typingLine}</span>;

  if (conversation.isGroup) {
    const others = conversation.members.filter((m) => m._id !== myId);
    const onlineCount = others.filter((m) => isOnline(m._id)).length;
    const names = ['You', ...others.map((m) => m.name.split(' ')[0])].join(', ');
    return <span className="truncate">{onlineCount ? `${onlineCount} online, ${names}` : names}</span>;
  }
  const other = otherMember(conversation, myId);
  if (!other) return <span>This account was deleted</span>;
  if (isOnline(other._id)) return <span className="font-medium text-online">Online</span>;
  return <span>{lastSeenLabel(lastSeen[other._id] ?? other.lastSeen)}</span>;
}

export function ChatWindow({ conversation, myId, className }) {
  const { isOnline } = useSocket();
  const [infoOpen, setInfoOpen] = useState(false);
  const [viewImage, setViewImage] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [droppedFile, setDroppedFile] = useState(null);
  const clearDropped = useCallback(() => setDroppedFile(null), []);
  const other = conversation.isGroup ? null : otherMember(conversation, myId);

  function onDrop(event) {
    event.preventDefault();
    setDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (!file) return;
    const problem = checkImage(file);
    if (problem) toast.error(problem);
    else setDroppedFile(file);
  }

  return (
    <section
      className={cn('relative flex h-full min-w-0 flex-1 flex-col bg-background', className)}
      aria-label={`Chat with ${conversationTitle(conversation, myId)}`}
      onDragOver={(e) => {
        if ([...e.dataTransfer.types].includes('Files')) {
          e.preventDefault();
          setDragging(true);
        }
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget) && setDragging(false)}
      onDrop={onDrop}
    >
      <header className="flex items-center gap-2 border-b bg-card px-2 py-2 sm:px-4">
        <Button asChild variant="ghost" size="icon" className="md:hidden" aria-label="Back to chats">
          <Link to="/">
            <ArrowLeft />
          </Link>
        </Button>
        <button onClick={() => setInfoOpen(true)} className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl px-1 py-1 text-left hover:bg-muted/70">
          {conversation.isGroup ? <GroupAvatar color={groupColor(conversation._id)} size="sm" /> : <UserAvatar name={other?.name} color={other?.avatarColor} size="sm" online={isOnline(other?._id)} />}
          <span className="min-w-0">
            <span className="block truncate font-bold">{conversationTitle(conversation, myId)}</span>
            <span className="block truncate text-[13px] text-muted-foreground">
              <Subtitle conversation={conversation} myId={myId} />
            </span>
          </span>
        </button>
        <Button variant="ghost" size="icon" onClick={() => setInfoOpen(true)} aria-label={conversation.isGroup ? 'Group info' : 'Contact info'} title={conversation.isGroup ? 'Group info' : 'Contact info'}>
          <Info />
        </Button>
      </header>

      <MessageList conversation={conversation} myId={myId} onOpenImage={setViewImage} />
      <Composer conversationId={conversation._id} pendingFile={droppedFile} onPendingFileHandled={clearDropped} />

      {dragging && (
        <div className="pointer-events-none absolute inset-3 z-10 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-primary bg-card/90 text-primary">
          <ImagePlus className="size-10" strokeWidth={1.5} />
          <p className="mt-2 font-semibold">Drop the photo to send it</p>
        </div>
      )}

      <GroupInfoDrawer open={infoOpen} onClose={() => setInfoOpen(false)} conversation={conversation} myId={myId} />
      <ImageViewer image={viewImage} onClose={() => setViewImage(null)} />
    </section>
  );
}
