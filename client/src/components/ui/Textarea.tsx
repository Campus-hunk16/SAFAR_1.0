import { useId, type TextareaHTMLAttributes } from 'react';
import FieldShell, { fieldClass } from './FieldShell';

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  error?: string;
  hint?: string;
}

export default function Textarea({ label, error, hint, id, className = '', rows = 4, ...rest }: TextareaProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell id={fieldId} label={label} error={error} hint={hint} required={rest.required}>
      <textarea
        id={fieldId}
        rows={rows}
        aria-invalid={!!error}
        className={`${fieldClass(!!error)} resize-y py-2.5 ${className}`}
        {...rest}
      />
    </FieldShell>
  );
}
