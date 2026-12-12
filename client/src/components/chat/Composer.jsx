// Write and send messages. Enter sends, Shift+Enter adds a new line.
// Sends "typing" events while you type, and lets you attach an image (button, paste or drag & drop).
import { useEffect, useRef, useState } from 'react';
import { ImagePlus, SendHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useChat } from '@/context/ChatContext';
import { cn } from '@/lib/utils';

const MAX_LENGTH = 2000;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const TYPING_IDLE_MS = 2500;

/** Checks a chosen file before we try to upload it */
export function checkImage(file) {
  if (!IMAGE_TYPES.includes(file.type)) return 'Choose a JPG, PNG, WebP or GIF image';
  if (file.size > MAX_IMAGE_BYTES) return 'The image must be 5 MB or smaller';
  return null;
}

function ImageSendDialog({ file, onClose, onSend }) {
  const [caption, setCaption] = useState('');
  const [preview, setPreview] = useState('');

  useEffect(() => {
    if (!file) return undefined;
    setCaption('');
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Send photo</DialogTitle>
          <DialogDescription className="truncate">{file?.name}</DialogDescription>
        </DialogHeader>
        {preview && <img src={preview} alt="Preview of the photo to send" className="max-h-[55dvh] w-full rounded-xl bg-muted object-contain" />}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSend(caption.trim());
          }}
          className="grid gap-4"
        >
          <Input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Add a caption (optional)" maxLength={MAX_LENGTH} autoFocus aria-label="Caption" />
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit">
              <SendHorizontal /> Send photo
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function Composer({ conversationId, pendingFile, onPendingFileHandled }) {
  const { sendText, sendImage, emitTyping } = useChat();
  const [text, setText] = useState('');
  const [file, setFile] = useState(null);
  const textareaRef = useRef(null);
  const fileRef = useRef(null);
  const typingRef = useRef({ active: false, timer: null });

  // A file dropped on the chat window (see ChatWindow) opens the send dialog
  useEffect(() => {
    if (pendingFile) {
      setFile(pendingFile);
      onPendingFileHandled?.();
    }
  }, [pendingFile, onPendingFileHandled]);

  // New chat opened: clear the box and stop "typing" in the old chat
  useEffect(() => {
    setText('');
    // Focus the box on computers; on phones this would pop the keyboard up over the messages
    if (window.matchMedia?.('(pointer: fine)').matches) textareaRef.current?.focus();
    const typing = typingRef.current;
    return () => {
      if (typing.active) emitTyping(conversationId, false);
      typing.active = false;
      clearTimeout(typing.timer);
    };
  }, [conversationId, emitTyping]);

  // Grow the text box with its content (up to about 6 lines)
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 160)}px`;
  }, [text]);

  function stopTyping() {
    const typing = typingRef.current;
    clearTimeout(typing.timer);
    if (typing.active) {
      typing.active = false;
      emitTyping(conversationId, false);
    }
  }

  function onChange(event) {
    setText(event.target.value);
    const typing = typingRef.current;
    if (!typing.active && event.target.value.trim()) {
      typing.active = true;
      emitTyping(conversationId, true); // short-lived event, never stored
    }
    clearTimeout(typing.timer);
    typing.timer = setTimeout(stopTyping, TYPING_IDLE_MS);
  }

  function submit() {
    const value = text.trim();
    if (!value) return;
    if (value.length > MAX_LENGTH) return toast.error(`Messages can be up to ${MAX_LENGTH} characters`);
    stopTyping();
    sendText(conversationId, value);
    setText('');
    textareaRef.current?.focus(); // keep the keyboard open for the next message
  }

  function pickFile(selected) {
    if (!selected) return;
    const problem = checkImage(selected);
    if (problem) return toast.error(problem);
    setFile(selected);
  }

  function onPaste(event) {
    const pasted = [...event.clipboardData.files].find((f) => f.type.startsWith('image/'));
    if (pasted) {
      event.preventDefault();
      pickFile(pasted);
    }
  }

  const tooLong = text.length > MAX_LENGTH;

  return (
    <div className="border-t bg-card px-3 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-4">
      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <Button type="button" variant="ghost" size="icon" onClick={() => fileRef.current?.click()} aria-label="Attach a photo" title="Attach a photo">
          <ImagePlus className="size-5" />
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept={IMAGE_TYPES.join(',')}
          hidden
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div className="min-w-0 flex-1">
          <textarea
            ref={textareaRef}
            value={text}
            onChange={onChange}
            onPaste={onPaste}
            onBlur={stopTyping}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                submit();
              }
            }}
            rows={1}
            placeholder="Write a message"
            aria-label="Message"
            className={cn(
              'block max-h-40 w-full resize-none rounded-2xl border border-transparent bg-muted px-4 py-2.5 text-[15px] leading-snug outline-none placeholder:text-muted-foreground focus-visible:border-ring/50 focus-visible:bg-card',
              tooLong && 'border-destructive'
            )}
          />
          {text.length > MAX_LENGTH - 200 && (
            <p className={cn('mt-1 px-2 text-right text-xs tabular', tooLong ? 'text-destructive' : 'text-muted-foreground')}>
              {text.length}/{MAX_LENGTH}
            </p>
          )}
        </div>
        <Button type="button" size="icon" className="rounded-full" onClick={submit} disabled={!text.trim() || tooLong} aria-label="Send message" title="Send (Enter)">
          <SendHorizontal className="size-5" />
        </Button>
      </div>

      <ImageSendDialog
        file={file}
        onClose={() => setFile(null)}
        onSend={(caption) => {
          sendImage(conversationId, file, caption);
          setFile(null);
        }}
      />
    </div>
  );
}
