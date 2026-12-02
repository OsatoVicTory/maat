import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import type { ReactNode } from "react";

/**
 * A confirmation sheet for actions that can't be undone: it restates every
 * field in words, shows the exact text QoreX will sign, and names the action.
 */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  children,
  signedText,
  action,
  onConfirm,
  busy,
  danger,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: ReactNode;
  signedText?: string;
  action: string;
  onConfirm: () => void;
  busy?: boolean;
  danger?: boolean;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-ink/60" />
        <Dialog.Content className="fixed inset-x-0 bottom-0 z-50 max-h-[90vh] overflow-y-auto border-t-4 border-crimson bg-paper p-5 sm:inset-x-auto sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:w-[min(640px,92vw)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:border sm:border-t-4 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <Dialog.Title className="title-card m-0 text-[1.5rem]">{title}</Dialog.Title>
            <Dialog.Close className="inline-flex size-9 items-center justify-center border border-ink/20 hover:border-ink" aria-label="Close">
              <X aria-hidden size={18} />
            </Dialog.Close>
          </div>
          <Dialog.Description asChild>
            <div className="mt-4 space-y-3 text-[15px] leading-6">{children}</div>
          </Dialog.Description>
          {signedText && (
            <div className="mt-5">
              <p className="eyebrow mb-2">QoreX will show this exact text</p>
              <pre className="m-0 overflow-x-auto border border-ink/20 bg-card p-3 font-mono text-[12px] leading-5 whitespace-pre-wrap break-all">{signedText}</pre>
            </div>
          )}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
            <Dialog.Close className="btn-secondary">Cancel</Dialog.Close>
            <button type="button" className={danger ? "btn-danger" : "btn-primary"} disabled={busy} onClick={onConfirm}>
              {busy ? "Waiting for QoreX…" : action}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
