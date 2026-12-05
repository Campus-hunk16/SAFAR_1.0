import type { ReactNode } from 'react';
import { CheckCircle2 } from 'lucide-react';

interface OptionCardProps {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  icon?: ReactNode;
  children?: ReactNode;
}

/** Large single-choice card (personality, budget, pace). */
export default function OptionCard({ selected, onSelect, title, description, icon, children }: OptionCardProps) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`relative flex w-full items-start gap-3 rounded-card border p-4 text-left transition-all duration-150 ${
        selected
          ? 'border-primary bg-primary-50 ring-4 ring-primary-100'
          : 'border-line bg-white hover:border-primary-200 hover:shadow-soft'
      }`}
    >
      {icon && (
        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            selected ? 'bg-primary text-white' : 'bg-primary-100 text-primary'
          }`}
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-ink">{title}</span>
        {description && <span className="mt-0.5 block text-sm text-muted">{description}</span>}
        {children}
      </span>
      {selected && <CheckCircle2 className="absolute top-3 right-3 h-5 w-5 text-primary" aria-hidden />}
    </button>
  );
}
