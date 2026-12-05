import { Link, type LinkProps } from 'react-router-dom';

type Variant = 'primary' | 'secondary' | 'ghost' | 'light';
type Size = 'sm' | 'md' | 'lg';

const variants: Record<Variant, string> = {
  primary: 'bg-primary text-white hover:bg-primary-600 shadow-soft',
  secondary: 'bg-white text-ink border border-line hover:border-primary-200 hover:bg-primary-50',
  ghost: 'text-ink hover:bg-primary-50',
  light: 'bg-white/15 text-white border border-white/30 hover:bg-white/25 backdrop-blur',
};
const sizes: Record<Size, string> = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

/** A router link styled like <Button>, for navigation actions. */
export default function ButtonLink({
  variant = 'primary',
  size = 'md',
  className = '',
  ...rest
}: LinkProps & { variant?: Variant; size?: Size }) {
  return (
    <Link
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-all duration-200 ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    />
  );
}
