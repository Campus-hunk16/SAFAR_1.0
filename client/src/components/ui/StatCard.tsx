import type { LucideIcon } from 'lucide-react';

export default function StatCard({ icon: Icon, label, value, hint }: { icon: LucideIcon; label: string; value: number | string; hint?: string }) {
  return (
    <div className="rounded-card border border-line bg-white p-4 shadow-soft">
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-100 text-primary">
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        {label}
      </div>
      <p className="mt-3 font-display text-2xl font-bold text-ink">{value}</p>
      {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}
