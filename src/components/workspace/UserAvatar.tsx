import { useEffect, useState } from 'react';
import { getUserInitials } from '@/src/lib/sessionState';

interface UserAvatarProps {
  displayName?: string;
  email?: string;
  photoURL?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  sm: 'w-8 h-8 text-[11px]',
  md: 'w-9 h-9 text-xs',
  lg: 'w-14 h-14 text-lg',
};

export function UserAvatar({
  displayName,
  email,
  photoURL,
  size = 'md',
  className = '',
}: UserAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const sizeClass = SIZE_CLASSES[size];
  const initials = getUserInitials(displayName, email);

  if (photoURL && !imgFailed && /^https?:\/\//i.test(photoURL)) {
    return (
      <img
        src={photoURL}
        alt={displayName || email || 'User avatar'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${sizeClass} rounded-full object-cover border border-[var(--border-hairline)] shrink-0 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-[#CCFF33] text-[#111418] font-display font-extrabold inline-flex items-center justify-center shrink-0 select-none ${className}`}
    >
      {initials}
    </span>
  );
}
