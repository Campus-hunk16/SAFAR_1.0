import type { ReactNode } from 'react';

/** Shared base styles for inputs, selects and textareas. */
export function fieldClass(hasError: boolean) {
  return `block w-full rounded-xl border bg-white px-3.5 text-sm text-ink placeholder:text-muted/70 transition-colors
    focus:outline-none focus:ring-4 disabled:cursor-not-allowed disabled:bg-lavender
    ${hasError ? 'border-red-400 focus:border-red-500 focus:ring-red-100' : 'border-line hover:border-primary-200 focus:border-primary focus:ring-primary-100'}`;
}

interface FieldShellProps {
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}

/** Label + control + hint/error, with ids wired for screen readers. */
export default function FieldShell({ id, label, error, hint, required, children }: FieldShellProps) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
        {required && <span className="ml-0.5 text-primary" aria-hidden>*</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
