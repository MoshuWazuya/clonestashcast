'use client';

import { cn } from '@/lib/utils';

export default function InfoField({ label, value, className }) {
  return (
    <div className={cn('flex flex-col gap-1 sm:gap-1.5', className)}>
      <p className="text-xs sm:text-sm font-normal text-muted-foreground">
        {label}
      </p>
      <p className="text-sm sm:text-base font-medium text-foreground break-words">
        {value || '—'}
      </p>
    </div>
  );
}
