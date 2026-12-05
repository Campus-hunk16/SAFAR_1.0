import { Loader2 } from 'lucide-react';

export default function Spinner({ label = 'Loading', className = 'h-5 w-5' }: { label?: string; className?: string }) {
  return (
    <span role="status" className="inline-flex items-center gap-2 text-muted">
      <Loader2 className={`animate-spin text-primary ${className}`} aria-hidden />
      <span className="sr-only">{label}</span>
    </span>
  );
}
