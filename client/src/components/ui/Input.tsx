import { useId, useState, type InputHTMLAttributes, type Ref } from 'react';
import { Eye, EyeOff, type LucideIcon } from 'lucide-react';
import FieldShell, { fieldClass } from './FieldShell';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  icon?: LucideIcon;
  ref?: Ref<HTMLInputElement>;
}

export default function Input({ label, error, hint, icon: Icon, id, className = '', ...rest }: InputProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  return (
    <FieldShell id={inputId} label={label} error={error} hint={hint} required={rest.required}>
      <div className="relative">
        {Icon && (
          <Icon className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden />
        )}
        <input
          id={inputId}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={`${fieldClass(!!error)} h-11 ${Icon ? 'pl-9' : ''} ${className}`}
          {...rest}
        />
      </div>
    </FieldShell>
  );
}

export function PasswordInput({ label, error, hint, id, className = '', ...rest }: Omit<InputProps, 'type' | 'icon'>) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell id={inputId} label={label} error={error} hint={hint} required={rest.required}>
      <div className="relative">
        <input
          id={inputId}
          type={visible ? 'text' : 'password'}
          aria-invalid={!!error}
          aria-describedby={error ? `${inputId}-error` : hint ? `${inputId}-hint` : undefined}
          className={`${fieldClass(!!error)} h-11 pr-11 ${className}`}
          {...rest}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-lg p-1.5 text-muted transition-colors hover:bg-primary-50 hover:text-ink"
          aria-label={visible ? 'Hide password' : 'Show password'}
        >
          {visible ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
        </button>
      </div>
    </FieldShell>
  );
}
