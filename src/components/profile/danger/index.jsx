'use client';

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import { LogOutIcon, TrashBinIcon } from '@/components/profile/icons';
import DangerItem from './danger-item';

const defaultDangerActions = [
  {
    id: 'logout-all',
    title: 'Logout all devices',
    description: 'Sign out from every active session on all devices.',
    buttonText: 'Logout',
    variant: 'outline',
    icon: <LogOutIcon className="size-4" />,
  },
  {
    id: 'delete-account',
    title: 'Delete account',
    description: 'Permanently remove your account and all associated user data.',
    buttonText: 'Delete',
    variant: 'danger-outline',
    icon: <TrashBinIcon className="size-4" />,
  },
];

export default function DangerZone({
  title = 'Danger Zone',
  items = defaultDangerActions,
  className,
  onLogout,
  onDelete,
}) {
  const handleAction = (id, customOnClick) => {
    if (customOnClick) {
      customOnClick();
      return;
    }
    if (id === 'logout-all') {
      onLogout?.();
    } else if (id === 'delete-account') {
      onDelete?.();
    }
  };

  return (
    <Card className={cn('border border-destructive/20 bg-card shadow-xs', className)}>
      <CardHeader className="pb-3 border-b border-border/50">
        <CardTitle className="text-base font-semibold sm:text-lg text-destructive">
          {title}
        </CardTitle>
        <p className="text-xs text-muted-foreground mt-0.5">
          Irreversible and security-critical actions for your account.
        </p>
      </CardHeader>

      <CardContent className="pt-2">
        {items.map((item, index) => (
          <DangerItem
            key={item.id}
            title={item.title}
            description={item.description}
            buttonText={item.buttonText}
            icon={item.icon}
            variant={item.variant}
            hasDivider={index < items.length - 1}
            onAction={() => handleAction(item.id, item.onClick)}
          />
        ))}
      </CardContent>
    </Card>
  );
}
