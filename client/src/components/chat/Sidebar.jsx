// Left column: my profile menu, search (chats + people), filter tabs, and the chat list.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Skeleton from '@mui/material/Skeleton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import { LogOut, MessageSquarePlus, Search, UserRound, Users, WifiOff, X } from 'lucide-react';
import { toast } from 'sonner';
import { GroupAvatar, UserAvatar } from '@/components/common/Avatar';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/context/ChatContext';
import { useSocket } from '@/context/SocketContext';
import { useDebounce } from '@/hooks/useDebounce';
import { errorMessage } from '@/lib/api';
import { conversationTitle, groupColor, otherMember, previewText, typingText } from '@/lib/conversation';
import { listTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { userService } from '@/services';
import { NewGroupDialog, ProfileDialog } from './Dialogs';

function ConversationItem({ conversation, active, myId }) {
  const { typing } = useChat();
  const { isOnline } = useSocket();
  const other = conversation.isGroup ? null : otherMember(conversation, myId);
  const unread = conversation.unreadCount ?? 0;
  const typingLine = typingText(typing[conversation._id], conversation.isGroup);
  const title = conversationTitle(conversation, myId);

  return (
    <li>
      <Link
        to={`/chat/${conversation._id}`}
        className={cn(
          'flex items-center gap-3 rounded-xl px-3 py-2.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
          active ? 'bg-accent' : 'hover:bg-muted'
        )}
        aria-current={active ? 'page' : undefined}
      >
        {conversation.isGroup ? (
          <GroupAvatar color={groupColor(conversation._id)} />
        ) : (
          <UserAvatar name={other?.name} color={other?.avatarColor} online={isOnline(other?._id)} />
        )}
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={cn('truncate', unread ? 'font-bold' : 'font-semibold')}>{title}</span>
            <span className={cn('shrink-0 text-xs tabular', unread ? 'font-semibold text-primary' : 'text-muted-foreground')}>
              {conversation.lastMessage ? listTime(conversation.lastMessageAt) : ''}
            </span>
          </span>
          <span className="mt-0.5 flex items-center justify-between gap-2">
            {typingLine ? (
              <span className="truncate text-sm font-medium text-primary">{typingLine}</span>
            ) : (
              <span className={cn('truncate text-sm', unread ? 'font-medium text-foreground' : 'text-muted-foreground')}>{previewText(conversation, myId)}</span>
            )}
            {unread > 0 && (
              <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-bold text-white tabular">
                {unread > 99 ? '99+' : unread}
                <span className="sr-only"> unread</span>
              </span>
            )}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ListSkeleton() {
  return (
    <ul className="grid gap-1 px-2" aria-hidden="true">
      {Array.from({ length: 6 }, (_, i) => (
        <li key={i} className="flex items-center gap-3 px-3 py-2.5">
          <Skeleton variant="circular" width={44} height={44} />
          <div className="flex-1">
            <Skeleton width="55%" />
            <Skeleton width="80%" />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function Sidebar({ activeId, className }) {
  const { user, logout } = useAuth();
  const { status } = useSocket();
  const { conversations, loaded, error, loadConversations, startDirectChat } = useChat();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('all');
  const [people, setPeople] = useState([]);
  const [searching, setSearching] = useState(false);
  const [groupOpen, setGroupOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const debounced = useDebounce(query.trim(), 300);
  const myId = user?._id;

  // Search people on the server (module 2: "search for users and start a conversation")
  useEffect(() => {
    if (debounced.length < 2) {
      setPeople([]);
      return undefined;
    }
    let cancelled = false;
    setSearching(true);
    userService
      .search(debounced)
      .then((users) => !cancelled && setPeople(users))
      .catch(() => !cancelled && setPeople([]))
      .finally(() => !cancelled && setSearching(false));
    return () => {
      cancelled = true;
    };
  }, [debounced]);

  // Chats that should appear: groups, chats with messages, and empty chats I started myself
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return conversations.filter((c) => {
      if (!c.isGroup && !c.lastMessage && c.createdBy !== myId && c._id !== activeId) return false;
      if (tab === 'unread' && !(c.unreadCount > 0)) return false;
      if (tab === 'groups' && !c.isGroup) return false;
      return !q || conversationTitle(c, myId).toLowerCase().includes(q);
    });
  }, [conversations, query, tab, myId, activeId]);

  const unreadChats = conversations.filter((c) => c.unreadCount > 0).length;

  async function openChatWith(person) {
    try {
      const conversation = await startDirectChat(person._id);
      setQuery('');
      navigate(`/chat/${conversation._id}`);
    } catch (e) {
      toast.error(errorMessage(e));
    }
  }

  return (
    <aside className={cn('flex h-full w-full flex-col bg-card md:w-[360px] md:shrink-0 md:border-r', className)} aria-label="Chats">
      {/* Header */}
      <div className="flex items-center gap-2 px-4 pt-4 pb-3">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="flex cursor-pointer items-center gap-2.5 rounded-full p-0.5 pr-3 text-left hover:bg-muted" aria-label="Open my menu">
              <UserAvatar name={user?.name} color={user?.avatarColor} size="sm" />
              <span className="truncate text-[15px] font-semibold">{user?.name}</span>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>
              <p className="font-semibold">{user?.name}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => setProfileOpen(true)}>
              <UserRound /> Profile
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setGroupOpen(true)}>
              <Users /> New group
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={logout}>
              <LogOut /> Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <Button variant="ghost" size="icon" className="ml-auto" onClick={() => setGroupOpen(true)} aria-label="New group" title="New group">
          <Users />
        </Button>
      </div>

      {status !== 'connected' && status !== 'connecting' && (
        <div className="mx-4 mb-2 flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900" role="status">
          <WifiOff className="size-4 shrink-0" /> Reconnecting… new messages will appear when you are back online.
        </div>
      )}

      {/* Search */}
      <div className="px-4">
        <label className="relative block">
          <span className="sr-only">Search chats and people</span>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats or find people"
            className="h-10 w-full rounded-full bg-muted pr-9 pl-9 text-[15px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
            maxLength={60}
          />
          {query && (
            <button onClick={() => setQuery('')} className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-full p-0.5 text-muted-foreground hover:bg-secondary" aria-label="Clear search">
              <X className="size-4" />
            </button>
          )}
        </label>
      </div>

      {/* Filter tabs (MUI) */}
      <div className="px-3 pt-2">
        <Tabs value={tab} onChange={(_e, v) => setTab(v)} aria-label="Filter chats" variant="fullWidth">
          <Tab value="all" label="All" />
          <Tab value="unread" label={unreadChats ? `Unread (${unreadChats})` : 'Unread'} />
          <Tab value="groups" label="Groups" />
        </Tabs>
      </div>

      {/* List */}
      <div className="min-h-0 flex-1 overflow-y-auto pt-2 pb-4">
        {!loaded ? (
          <ListSkeleton />
        ) : error ? (
          <div className="mx-4 rounded-xl bg-red-50 p-4 text-sm text-red-800">
            <p className="font-semibold">Could not load your chats</p>
            <p className="mt-1">{error}</p>
            <Button size="sm" variant="outline" className="mt-3" onClick={loadConversations}>
              Try again
            </Button>
          </div>
        ) : (
          <>
            {visible.length > 0 && (
              <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5 px-2">
                {visible.map((c) => (
                  <ConversationItem key={c._id} conversation={c} active={c._id === activeId} myId={myId} />
                ))}
              </ul>
            )}

            {visible.length === 0 && !query && (
              <div className="px-6 py-10 text-center">
                <MessageSquarePlus className="mx-auto size-8 text-primary" strokeWidth={1.6} />
                <p className="mt-3 font-semibold">{tab === 'all' ? 'No chats yet' : tab === 'unread' ? 'You are all caught up' : 'No groups yet'}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {tab === 'groups' ? 'Create a group with 2 or more people.' : 'Type a name or email in the search box to start a chat.'}
                </p>
                {tab !== 'unread' && (
                  <Button variant="outline" size="sm" className="mt-4" onClick={() => setGroupOpen(true)}>
                    <Users /> New group
                  </Button>
                )}
              </div>
            )}

            {query.trim().length >= 2 && (
              <section className="mt-3 px-2" aria-label="People">
                <p className="px-3 pb-1 text-xs font-semibold text-muted-foreground">People</p>
                {searching && people.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">Searching…</p>
                ) : people.length === 0 ? (
                  <p className="px-3 py-2 text-sm text-muted-foreground">Nobody found for “{query.trim()}”. Try their full email.</p>
                ) : (
                  <ul className="grid grid-cols-[minmax(0,1fr)] gap-0.5">
                    {people.map((p) => (
                      <li key={p._id}>
                        <button onClick={() => openChatWith(p)} className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-muted">
                          <UserAvatar name={p.name} color={p.avatarColor} size="sm" online={p.online} />
                          <span className="min-w-0">
                            <span className="block truncate font-semibold">{p.name}</span>
                            <span className="block truncate text-xs text-muted-foreground">{p.email}</span>
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>

      <NewGroupDialog open={groupOpen} onOpenChange={setGroupOpen} />
      <ProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </aside>
  );
}
