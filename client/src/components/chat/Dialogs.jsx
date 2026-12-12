// Dialogs: new group, profile, confirm, image viewer.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { FormField, PasswordInput } from '@/components/common/Feedback';
import { UserAvatar } from '@/components/common/Avatar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { Separator } from '@/components/ui/misc';
import { useAuth } from '@/context/AuthContext';
import { useChat } from '@/context/ChatContext';
import { errorMessage } from '@/lib/api';
import { imageUrl } from '@/lib/images';
import { userService } from '@/services';
import { PeoplePicker } from './PeoplePicker';

/** "Are you sure?" – the confirm button names the exact action */
export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, cancelLabel = 'Cancel', destructive, onConfirm }) {
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'default'}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm();
                onOpenChange(false);
              } catch (error) {
                toast.error(errorMessage(error));
              } finally {
                setBusy(false);
              }
            }}
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Module 5: create a group of 3 or more people */
export function NewGroupDialog({ open, onOpenChange }) {
  const { createGroup } = useChat();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [members, setMembers] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName('');
      setMembers([]);
      setErrors({});
    }
  }, [open]);

  async function submit(event) {
    event.preventDefault();
    const next = {};
    if (name.trim().length < 2) next.name = 'Give the group a name (at least 2 characters)';
    if (members.length < 2) next.members = 'Choose at least 2 people – a group has 3 or more members';
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    try {
      const group = await createGroup(name.trim(), members.map((m) => m._id));
      toast.success(`Group "${group.name}" created`);
      onOpenChange(false);
      navigate(`/chat/${group._id}`);
    } catch (error) {
      setErrors({ name: error.fieldErrors?.name, members: error.fieldErrors?.memberIds ?? (!error.fieldErrors?.name ? error.message : undefined) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New group</DialogTitle>
          <DialogDescription>You will be the group admin. Admins can rename the group and add or remove people.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="grid gap-5" noValidate>
          <FormField label="Group name" htmlFor="group-name" error={errors.name}>
            <Input id="group-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. Goa Trip" autoFocus aria-invalid={!!errors.name} />
          </FormField>
          <PeoplePicker value={members} onChange={setMembers} label="Members" error={errors.members} />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" loading={busy}>
              Create group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Edit my name and status line, or delete my account */
export function ProfileDialog({ open, onOpenChange }) {
  const { user, setUser, logout } = useAuth();
  const [name, setName] = useState('');
  const [about, setAbout] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState('');

  useEffect(() => {
    if (open && user) {
      setName(user.name);
      setAbout(user.about ?? '');
      setErrors({});
      setDeleting(false);
      setPassword('');
    }
  }, [open, user]);

  async function save(event) {
    event.preventDefault();
    if (name.trim().length < 2) return setErrors({ name: 'Name must be at least 2 characters' });
    setBusy(true);
    try {
      setUser(await userService.updateMe({ name: name.trim(), about: about.trim() }));
      toast.success('Profile saved');
      onOpenChange(false);
    } catch (error) {
      setErrors(error.fieldErrors ?? {});
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function deleteAccount() {
    setBusy(true);
    try {
      await userService.deleteMe(password);
      toast.success('Your account was deleted');
      logout();
    } catch (error) {
      setErrors({ password: error.fieldErrors?.password ?? error.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Your profile</DialogTitle>
          <DialogDescription>{user?.email}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-center">
          <UserAvatar name={name || user?.name} color={user?.avatarColor} size="xl" />
        </div>
        <form onSubmit={save} className="grid gap-4" noValidate>
          <FormField label="Name" htmlFor="p-name" error={errors.name}>
            <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={50} aria-invalid={!!errors.name} />
          </FormField>
          <FormField label="About" htmlFor="p-about" error={errors.about} hint={`${about.length}/140`}>
            <Textarea id="p-about" rows={2} value={about} onChange={(e) => setAbout(e.target.value)} maxLength={140} />
          </FormField>
          <Button type="submit" loading={busy && !deleting} className="justify-self-end">
            Save profile
          </Button>
        </form>
        <Separator />
        {deleting ? (
          <div className="grid gap-3">
            <p className="text-sm">Deleting removes your account and your one-to-one chats, and takes you out of every group. Enter your password to confirm.</p>
            <FormField label="Password" htmlFor="del-pw" error={errors.password}>
              <PasswordInput id="del-pw" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setDeleting(false)} disabled={busy}>
                Keep my account
              </Button>
              <Button variant="destructive" loading={busy} disabled={!password} onClick={deleteAccount}>
                Delete account
              </Button>
            </div>
          </div>
        ) : (
          <Button variant="link" className="justify-self-start text-destructive" onClick={() => setDeleting(true)}>
            Delete my account
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Full-size photo */
export function ImageViewer({ image, onClose }) {
  return (
    <Dialog open={Boolean(image)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-4xl gap-2 bg-[#0d0f17] p-3 text-white sm:p-4">
        <DialogTitle className="sr-only">Photo</DialogTitle>
        {image && (
          <>
            <img src={imageUrl(image.url, 1600)} alt={image.caption || 'Shared photo'} className="max-h-[78dvh] w-full rounded-lg object-contain" />
            <div className="flex items-center justify-between gap-3 px-1 text-sm">
              <span className="truncate">{image.caption}</span>
              <a href={imageUrl(image.url)} target="_blank" rel="noopener noreferrer" className="shrink-0 font-semibold underline">
                Open original
              </a>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
