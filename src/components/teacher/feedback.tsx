"use client";

/**
 * Teacher-portal feedback: toasts ("Saved.") and a confirmation dialog that
 * replaces window.confirm. Modeled on the Taikun admin Toaster.
 *
 *   const toast = useToast();      toast("Lesson saved.");  toast("Could not save", false);
 *   const confirm = useConfirm();  if (!(await confirm({ title, message, danger: true }))) return;
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

type Toast = { id: number; ok: boolean; text: string };
type ConfirmOptions = { title: string; message?: string; confirmLabel?: string; cancelLabel?: string; danger?: boolean };
type PendingConfirm = ConfirmOptions & { resolve: (value: boolean) => void };

const ToastContext = createContext<(text: string, ok?: boolean) => void>(() => {});
const ConfirmContext = createContext<(options: ConfirmOptions) => Promise<boolean>>(async () => false);

export const useToast = () => useContext(ToastContext);
export const useConfirm = () => useContext(ConfirmContext);

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

function CheckIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-3.5 size-4 shrink-0 text-sa-ok" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="mt-3.5 size-4 shrink-0 text-sa-alert" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 8v4M12 16h.01" />
    </svg>
  );
}

function ConfirmDialog({ pending, onClose }: { pending: PendingConfirm | null; onClose: (value: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (pending && !el.open) {
      el.showModal();
      // Safe default for destructive actions: focus starts on Cancel.
      cancelButton.current?.focus();
    } else if (!pending && el.open) {
      el.close();
    }
  }, [pending]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="confirm-title"
      aria-describedby={pending?.message ? "confirm-message" : undefined}
      // Escape key or backdrop click = cancel.
      onCancel={(event) => {
        event.preventDefault();
        onClose(false);
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose(false);
      }}
      className="teacher-confirm m-auto w-[min(28rem,calc(100vw-2rem))] rounded-2xl border border-sa-line bg-sa-panel p-0 text-sa-ink shadow-2xl shadow-black/20 backdrop:bg-sa-ink/45"
    >
      {pending ? (
        <div className="p-6">
          <h2 id="confirm-title" className="text-lg font-bold tracking-tight">
            {pending.title}
          </h2>
          {pending.message ? (
            <p id="confirm-message" className="mt-2 text-sm leading-relaxed text-sa-muted">
              {pending.message}
            </p>
          ) : null}
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button
              ref={cancelButton}
              type="button"
              onClick={() => onClose(false)}
              className="inline-flex min-h-11 items-center justify-center rounded-lg border border-sa-edge bg-sa-raised px-4 text-sm font-semibold text-sa-ink hover:bg-sa-hover lg:min-h-10"
            >
              {pending.cancelLabel ?? "Cancel"}
            </button>
            <button
              type="button"
              onClick={() => onClose(true)}
              className={cx(
                "inline-flex min-h-11 items-center justify-center rounded-lg px-4 text-sm font-semibold text-white lg:min-h-10",
                pending.danger ? "bg-sa-alert hover:bg-[#8c1123]" : "bg-sa-accent-dark hover:bg-[#723c0d]",
              )}
            >
              {pending.confirmLabel ?? "Confirm"}
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const nextId = useRef(0);

  const dismiss = useCallback((id: number) => setToasts((list) => list.filter((toast) => toast.id !== id)), []);

  const push = useCallback(
    (text: string, ok = true) => {
      const id = ++nextId.current;
      setToasts((list) => [...list.slice(-2), { id, ok, text }]);
      // Success messages fade on their own; errors stay until dismissed.
      if (ok) window.setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        setPending({ ...options, resolve });
      }),
    [],
  );

  const closeConfirm = (value: boolean) => {
    pending?.resolve(value);
    setPending(null);
  };

  const renderList = (ok: boolean) =>
    toasts
      .filter((toast) => toast.ok === ok)
      .map((toast) => (
        <div
          key={toast.id}
          className={cx(
            "teacher-toast pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-sa-raised py-1 pr-1 pl-4 text-sm text-sa-ink shadow-xl shadow-black/15",
            ok ? "border-sa-ok/50" : "border-sa-alert",
          )}
        >
          {ok ? <CheckIcon /> : <AlertIcon />}
          <span className="min-w-0 flex-1 py-3 break-words">{toast.text}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss message"
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-sa-muted hover:text-sa-ink"
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ));

  return (
    <ToastContext.Provider value={push}>
      <ConfirmContext.Provider value={confirm}>
        {children}
        <ConfirmDialog pending={pending} onClose={closeConfirm} />
        <div className="pointer-events-none fixed inset-x-3 bottom-3 z-50 flex flex-col gap-2 sm:right-5 sm:bottom-5 sm:left-auto sm:w-96">
          <div role="status" aria-live="polite" className="flex flex-col gap-2">
            {renderList(true)}
          </div>
          <div role="alert" className="flex flex-col gap-2">
            {renderList(false)}
          </div>
        </div>
      </ConfirmContext.Provider>
    </ToastContext.Provider>
  );
}
