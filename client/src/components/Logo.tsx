interface LogoProps {
  /** `color` for light backgrounds, `white` for the purple brand panels. */
  variant?: 'color' | 'white';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const HEIGHTS = { sm: 'h-8', md: 'h-9 sm:h-10', lg: 'h-12' } as const;

/** The official SAFAR logo (owner-supplied artwork, transparent PNG in /public/brand). */
export default function Logo({ variant = 'color', size = 'md', className = '' }: LogoProps) {
  return (
    <img
      src={variant === 'white' ? '/brand/safar-logo-white.png' : '/brand/safar-logo.png'}
      alt="SAFAR"
      className={`w-auto select-none ${HEIGHTS[size]} ${className}`}
      draggable={false}
    />
  );
}
