"use client";

import { startTransition, useActionState, useEffect, useRef } from "react";
import type { ActionState } from "@/app/admin/actions";

type Action = (state: ActionState, form: FormData) => Promise<ActionState>;

/**
 * Form bound to a server action with inline success/error messages. What was typed is kept when the
 * action returns an error; the form resets only after a success (unless `resetOnSuccess` is false,
 * for edit forms whose fields already show the saved values).
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  className = "",
  pendingLabel = "Saving…",
  danger = false,
  encType,
  resetOnSuccess = true,
  confirm,
  onSuccess,
}: {
  action: Action;
  children: React.ReactNode;
  submitLabel: string;
  className?: string;
  pendingLabel?: string;
  danger?: boolean;
  encType?: "multipart/form-data";
  resetOnSuccess?: boolean;
  /** Asks for a second tap before submitting (for destructive actions). */
  confirm?: string;
  onSuccess?: (state: ActionState) => void;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);
  const armed = useRef(false);

  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) form.current?.reset();
      onSuccess?.(state);
    }
  }, [state, resetOnSuccess, onSuccess]);

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (confirm && !armed.current) {
      armed.current = true;
      const btn = e.currentTarget.querySelector<HTMLButtonElement>("button[type=submit]");
      if (btn) {
        btn.textContent = confirm;
        setTimeout(() => {
          armed.current = false;
          btn.textContent = submitLabel;
        }, 4000);
      }
      return;
    }
    armed.current = false;
    const data = new FormData(e.currentTarget);
    startTransition(() => formAction(data));
  }

  return (
    <form ref={form} onSubmit={onSubmit} className={className} encType={encType}>
      {children}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="submit"
          className={`btn btn-sm ${danger ? "btn-primary bg-danger hover:bg-danger/90" : "btn-primary"}`}
          disabled={pending}
        >
          {pending && <span className="btn-spinner mr-1" aria-hidden="true" />}
          <span>{pending ? pendingLabel : submitLabel}</span>
        </button>
        {state?.ok && (
          <p className="animate-pop-in inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-success/10 px-3 py-1.5 text-sm font-medium text-success" role="status">
            <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.857-9.809a.75.75 0 00-1.214-.882l-3.483 4.79-1.88-1.88a.75.75 0 10-1.06 1.061l2.5 2.5a.75.75 0 001.137-.089l4-5.5z" clipRule="evenodd" />
            </svg>
            <span>{state.ok}</span>
          </p>
        )}
        {state?.error && (
          <p className="animate-shake inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] bg-danger/10 px-3 py-1.5 text-sm font-medium text-danger" role="alert">
            <svg width="15" height="15" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-8-5a.75.75 0 01.75.75v4.5a.75.75 0 01-1.5 0v-4.5A.75.75 0 0110 5zm0 10a1 1 0 100-2 1 1 0 000 2z" clipRule="evenodd" />
            </svg>
            <span>{state.error}</span>
          </p>
        )}
      </div>
    </form>
  );
}
