import { Check } from 'lucide-react';
import type { ReactNode } from 'react';

interface ChipProps {
  selected: boolean;
  onToggle: () => void;
  children: ReactNode;
}

/** Toggleable pill used for multi-select options (interests, moods…). */
export default function Chip({ selected, onToggle, children }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-sm font-medium transition-all duration-150 ${
        selected
          ? 'border-primary bg-primary text-white shadow-soft'
          : 'border-line bg-white text-ink hover:border-primary-200 hover:bg-primary-50'
      }`}
    >
      {selected && <Check className="h-3.5 w-3.5" aria-hidden />}
      {children}
    </button>
  );
}
