// The main screen. Desktop: chat list + open chat side by side.
// Phone: one at a time (the list at "/", the chat at "/chat/:id").
import { useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import CircularProgress from '@mui/material/CircularProgress';
import { ChatWindow } from '@/components/chat/ChatWindow';
import { Sidebar } from '@/components/chat/Sidebar';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/context/ChatContext';
import { cn } from '@/lib/utils';

function EmptyState() {
  return (
    <div className="chat-backdrop hidden flex-1 flex-col items-center justify-center px-6 text-center md:flex">
      <div className="max-w-sm rounded-3xl bg-card/90 px-8 py-10 shadow-sm">
        <svg viewBox="0 0 120 80" className="mx-auto w-32" aria-hidden="true">
          <rect x="4" y="8" width="68" height="34" rx="14" fill="#fff" stroke="#E1E4EA" />
          <rect x="48" y="38" width="68" height="34" rx="14" fill="#2F44FF" />
          <circle cx="26" cy="25" r="3.5" fill="#B9BFCC" />
          <circle cx="38" cy="25" r="3.5" fill="#B9BFCC" />
          <circle cx="50" cy="25" r="3.5" fill="#B9BFCC" />
          <rect x="62" y="52" width="40" height="6" rx="3" fill="#fff" opacity=".85" />
        </svg>
        <h2 className="mt-5 text-xl font-bold">Pick a chat to start messaging</h2>
        <p className="mt-2 text-[15px] text-muted-foreground">Choose a conversation on the left, or search for someone by name or email to start a new one.</p>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
      <h2 className="text-xl font-bold">This chat is not available</h2>
      <p className="max-w-sm text-muted-foreground">It may have been deleted, or you are no longer a member.</p>
      <Button asChild variant="outline">
        <Link to="/">Back to chats</Link>
      </Button>
    </div>
  );
}

export default function ChatPage() {
  const { conversationId } = useParams();
  const { user } = useAuth();
  const { conversations, loaded, openConversation, refreshConversation } = useChat();
  const conversation = conversations.find((c) => c._id === conversationId);

  // Tell the chat context which chat is open (loads history, marks it read)
  useEffect(() => {
    openConversation(conversationId ?? null);
    return () => openConversation(null);
  }, [conversationId, openConversation]);

  // Opened from a link before the list knew about it
  useEffect(() => {
    if (loaded && conversationId && !conversation) refreshConversation(conversationId);
  }, [loaded, conversationId, conversation, refreshConversation]);

  return (
    <div className="flex h-full overflow-hidden">
      <Sidebar activeId={conversationId} className={cn(conversationId && 'hidden md:flex')} />
      {!conversationId ? (
        <EmptyState />
      ) : conversation ? (
        <ChatWindow key={conversation._id} conversation={conversation} myId={user._id} />
      ) : !loaded ? (
        <div className="flex flex-1 items-center justify-center">
          <CircularProgress size={30} />
        </div>
      ) : (
        <NotFound />
      )}
    </div>
  );
}
