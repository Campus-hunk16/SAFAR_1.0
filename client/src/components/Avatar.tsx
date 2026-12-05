import { AVATAR_META, type AvatarKey } from '../constants/avatars';
import { initials } from '../utils/format';

const SIZES = {
  sm: { box: 'h-8 w-8 text-xs', icon: 'h-4 w-4' },
  md: { box: 'h-10 w-10 text-sm', icon: 'h-5 w-5' },
  lg: { box: 'h-20 w-20 text-2xl', icon: 'h-9 w-9' },
} as const;

/** A built-in illustrated avatar, or the traveller's initials when none is chosen. */
export default function Avatar({ avatar, name, size = 'md' }: { avatar: AvatarKey | null | undefined; name: string; size?: keyof typeof SIZES }) {
  const s = SIZES[size];
  const meta = avatar ? AVATAR_META[avatar] : null;
  if (meta) {
    const Icon = meta.icon;
    return (
      <span className={`inline-flex shrink-0 items-center justify-center rounded-full ${meta.className} ${s.box}`} aria-hidden>
        <Icon className={s.icon} />
      </span>
    );
  }
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-primary font-semibold text-white ${s.box}`} aria-hidden>
      {initials(name)}
    </span>
  );
}
