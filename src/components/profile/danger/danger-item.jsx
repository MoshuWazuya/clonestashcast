'use client';

import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function DangerItem({
  title,
  description,
  buttonText,
  icon,
  variant = 'outline',
  hasDivider = false,
  className,
  onAction,
}) {
  return (
    <div
      className={cn(
        'flex flex-col justify-between gap-4 py-4 first:pt-0 sm:flex-row sm:items-center',
        hasDivider && 'border-b border-border/50 pb-4',
        className
      )}
    >
      <div>
        <h4 className="mb-1 text-sm sm:text-base font-medium text-foreground">
          {title}
        </h4>
        <p className="text-xs sm:text-sm text-muted-foreground">
          {description}
        </p>
      </div>
      <div className="flex shrink-0 items-center">
        <Button
          type="button"
          size="sm"
          variant={variant === 'danger-outline' ? 'destructive' : 'outline'}
          onClick={onAction}
          className="gap-2 text-xs"
        >
          {icon}
          <span>{buttonText}</span>
        </Button>
      </div>
    </div>
  );
}
