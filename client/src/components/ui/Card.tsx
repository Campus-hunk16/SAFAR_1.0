import type { HTMLAttributes, ReactNode } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  padding?: 'none' | 'sm' | 'md' | 'lg';
  interactive?: boolean;
}

const paddings = { none: '', sm: 'p-4', md: 'p-5 sm:p-6', lg: 'p-6 sm:p-8' };

export default function Card({ padding = 'md', interactive = false, className = '', ...rest }: CardProps) {
  return (
    <div
      className={`rounded-card border border-line bg-white shadow-soft ${paddings[padding]} ${
        interactive ? 'transition-all duration-200 hover:-translate-y-0.5 hover:border-primary-200 hover:shadow-lift' : ''
      } ${className}`}
      {...rest}
    />
  );
}

export function CardHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-base font-semibold sm:text-lg">{title}</h2>
        {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
