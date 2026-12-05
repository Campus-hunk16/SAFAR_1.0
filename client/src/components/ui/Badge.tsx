import type { ReactNode } from 'react';

type Tone = 'primary' | 'neutral' | 'success' | 'warning' | 'danger';

const tones: Record<Tone, string> = {
  primary: 'bg-primary-100 text-primary-700',
  neutral: 'bg-lavender text-muted border border-line',
  success: 'bg-emerald-50 text-emerald-700',
  warning: 'bg-amber-50 text-amber-700',
  danger: 'bg-red-50 text-red-700',
};

export default function Badge({ tone = 'primary', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  );
}
