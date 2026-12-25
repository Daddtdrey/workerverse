'use client';

import { startTransition, useActionState, useEffect, useRef, type ReactNode } from 'react';
import type { FormState } from '@/app/actions.ts';

/**
 * Submits to a server action, shows its message, and moves focus to the field that needs fixing.
 * Submitting through onSubmit keeps what the person typed when there is an error.
 */
export function ActionForm({
  action,
  submit,
  busy = 'Saving…',
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  busy?: string;
  children: ReactNode;
}) {
  const [state, dispatch, pending] = useActionState(action, null);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state?.field) return;
    const input = form.current?.querySelector<HTMLElement>(`[name="${state.field}"]`);
    input?.setAttribute('aria-invalid', 'true');
    input?.setAttribute('aria-describedby', 'form-message');
    input?.focus();
    return () => {
      input?.removeAttribute('aria-invalid');
      input?.removeAttribute('aria-describedby');
    };
  }, [state]);

  return (
    <form
      ref={form}
      action={dispatch}
      noValidate
      className="panel space-y-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div aria-live="polite" id="form-message">
        {!pending && state?.error && (
          <p className="rounded-lg bg-[#fdecea] px-4 py-3 font-semibold text-bad">{state.error}</p>
        )}
        {!pending && state?.ok && (
          <p className="rounded-lg bg-[#e6f4ec] px-4 py-3 font-semibold text-good">{state.ok}</p>
        )}
      </div>
      <button className="btn w-full sm:w-auto" disabled={pending}>
        {pending ? busy : submit}
      </button>
    </form>
  );
}
