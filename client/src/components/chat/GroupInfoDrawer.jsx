// Side panel (MUI Drawer) with chat details.
// Groups: members, admin badge, rename / add / remove (admins only), leave group.
import { useEffect, useState } from 'react';
import Drawer from '@mui/material/Drawer';
import { Check, LogOut, Pencil, UserMinus, UserPlus, X } from 'lucide-react';
import { toast } from 'sonner';
import { GroupAvatar, UserAvatar } from '@/components/common/Avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/misc';
import { useChat } from '@/context/ChatContext';
import { useSocket } from '@/context/SocketContext';
import { errorMessage } from '@/lib/api';
import { conversationTitle, groupColor, isAdmin, otherMember } from '@/lib/conversation';
import { lastSeenLabel, plural } from '@/lib/format';
import { ConfirmDialog } from './Dialogs';
import { PeoplePicker } from './PeoplePicker';

export function GroupInfoDrawer({ open, onClose, conversation, myId }) {
  const { renameGroup, addMembers, removeMember } = useChat();
  const { isOnline, lastSeen } = useSocket();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [adding, setAdding] = useState([]);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null); // { kind: 'remove' | 'leave', member }

  useEffect(() => {
    setEditing(false);
    setAdding([]);
    setName(conversation?.name ?? '');
  }, [conversation?._id, conversation?.name, open]);

  if (!conversation) return null;
  const amAdmin = isAdmin(conversation, myId);
  const members = [...conversation.members].sort((a, b) => {
    if (a._id === myId) return -1;
    if (b._id === myId) return 1;
    return Number(isAdmin(conversation, b._id)) - Number(isAdmin(conversation, a._id)) || a.name.localeCompare(b.name);
  });

  async function run(task, success) {
    setBusy(true);
    try {
      await task();
      if (success) toast.success(success);
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function saveName(event) {
    event.preventDefault();
    if (name.trim().length < 2) return toast.error('Group names need at least 2 characters');
    if (await run(() => renameGroup(conversation._id, name.trim()), 'Group renamed')) setEditing(false);
  }

  async function saveMembers() {
    if (await run(() => addMembers(conversation._id, adding.map((u) => u._id)), `Added ${adding.map((u) => u.name.split(' ')[0]).join(', ')}`)) setAdding([]);
  }

  // One-to-one: a simple contact card
  if (!conversation.isGroup) {
    const other = otherMember(conversation, myId);
    const online = isOnline(other?._id);
    return (
      <Drawer anchor="right" open={open} onClose={onClose}>
        <div className="flex items-center justify-between border-b px-4 py-3">
          <h2 className="font-bold">Contact info</h2>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
            <X />
          </Button>
        </div>
        <div className="flex flex-col items-center px-6 py-8 text-center">
          <UserAvatar name={other?.name} color={other?.avatarColor} size="xl" online={online} />
          <h3 className="mt-4 text-xl font-bold">{other?.name ?? 'Deleted user'}</h3>
          <p className="text-sm text-muted-foreground">{other?.email}</p>
          <p className={`mt-2 text-sm font-medium ${online ? 'text-online' : 'text-muted-foreground'}`}>{online ? 'Online' : lastSeenLabel(lastSeen[other?._id] ?? other?.lastSeen)}</p>
        </div>
        {other?.about && (
          <div className="px-6">
            <Separator />
            <p className="pt-4 text-xs font-semibold text-muted-foreground">About</p>
            <p className="mt-1">{other.about}</p>
          </div>
        )}
      </Drawer>
    );
  }

  return (
    <Drawer anchor="right" open={open} onClose={onClose}>
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="font-bold">Group info</h2>
        <Button variant="ghost" size="icon" onClick={onClose} aria-label="Close">
          <X />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div className="flex flex-col items-center px-6 pt-8 pb-6 text-center">
          <GroupAvatar color={groupColor(conversation._id)} size="xl" />
          {editing ? (
            <form onSubmit={saveName} className="mt-4 flex w-full items-center gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} autoFocus aria-label="Group name" />
              <Button size="icon" type="submit" loading={busy} aria-label="Save name">
                <Check />
              </Button>
              <Button size="icon" variant="ghost" type="button" onClick={() => setEditing(false)} aria-label="Cancel">
                <X />
              </Button>
            </form>
          ) : (
            <h3 className="mt-4 flex items-center gap-1 text-xl font-bold">
              {conversationTitle(conversation, myId)}
              {amAdmin && (
                <Button variant="ghost" size="icon" className="size-8" onClick={() => setEditing(true)} aria-label="Rename group" title="Rename group">
                  <Pencil className="size-4" />
                </Button>
              )}
            </h3>
          )}
          <p className="text-sm text-muted-foreground">Group with {plural(conversation.members.length, 'member')}</p>
        </div>

        {amAdmin && (
          <div className="grid gap-3 px-5 pb-5">
            <PeoplePicker value={adding} onChange={setAdding} excludeIds={conversation.members.map((m) => m._id)} label="Add members" />
            {adding.length > 0 && (
              <Button onClick={saveMembers} loading={busy}>
                <UserPlus /> Add {plural(adding.length, 'person', 'people')}
              </Button>
            )}
          </div>
        )}

        <Separator />
        <p className="px-5 pt-4 pb-1 text-xs font-semibold text-muted-foreground">{plural(conversation.members.length, 'member')}</p>
        <ul className="px-2 pb-4">
          {members.map((member) => {
            const me = member._id === myId;
            const admin = isAdmin(conversation, member._id);
            const online = isOnline(member._id);
            return (
              <li key={member._id} className="group flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-muted">
                <UserAvatar name={member.name} color={member.avatarColor} size="sm" online={online} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{me ? 'You' : member.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{online ? 'Online' : member.about}</span>
                </span>
                {admin && <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">Admin</span>}
                {amAdmin && !me && (
                  <Button variant="ghost" size="icon" className="size-8 text-muted-foreground hover:text-destructive" onClick={() => setConfirm({ kind: 'remove', member })} aria-label={`Remove ${member.name}`} title="Remove from group">
                    <UserMinus className="size-4" />
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      </div>

      <div className="border-t p-4">
        <Button variant="outline" className="w-full text-destructive hover:text-destructive" onClick={() => setConfirm({ kind: 'leave' })}>
          <LogOut /> Leave group
        </Button>
      </div>

      <ConfirmDialog
        open={Boolean(confirm)}
        onOpenChange={(next) => !next && setConfirm(null)}
        destructive
        title={confirm?.kind === 'leave' ? `Leave ${conversation.name}?` : `Remove ${confirm?.member?.name}?`}
        description={
          confirm?.kind === 'leave'
            ? amAdmin && conversation.admins.length === 1
              ? 'You are the only admin. The longest-standing member will become admin.'
              : 'You will stop getting messages from this group.'
            : 'They will stop getting messages from this group. You can add them again later.'
        }
        confirmLabel={confirm?.kind === 'leave' ? 'Leave group' : 'Remove'}
        cancelLabel={confirm?.kind === 'leave' ? 'Stay in group' : 'Keep member'}
        onConfirm={async () => {
          if (confirm.kind === 'leave') {
            await removeMember(conversation._id, myId);
            toast.success(`You left ${conversation.name}`);
            onClose();
          } else {
            await removeMember(conversation._id, confirm.member._id);
            toast.success(`${confirm.member.name} was removed`);
          }
        }}
      />
    </Drawer>
  );
}
