import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from 'lucide-react';

type Variant = 'info' | 'success' | 'warning' | 'error';

const variants: Record<Variant, { icon: typeof Info; className: string }> = {
  info: { icon: Info, className: 'border-primary-200 bg-primary-50 text-primary-700' },
  success: { icon: CheckCircle2, className: 'border-emerald-200 bg-emerald-50 text-emerald-800' },
  warning: { icon: TriangleAlert, className: 'border-amber-200 bg-amber-50 text-amber-800' },
  error: { icon: AlertCircle, className: 'border-red-200 bg-red-50 text-red-700' },
};

export default function Alert({ variant = 'info', title, children }: { variant?: Variant; title?: string; children?: ReactNode }) {
  const { icon: Icon, className } = variants[variant];
  return (
    <div role={variant === 'error' ? 'alert' : 'status'} className={`flex gap-3 rounded-xl border px-4 py-3 text-sm ${className}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
      <div className="space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
