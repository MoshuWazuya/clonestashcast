'use client';

import { useState, useEffect } from 'react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { supabase } from '@/supabaseClient';

export function UserAvatarProfile({ className, showInfo = false, user: propUser }) {
  const [user, setUser] = useState(propUser || null);

  useEffect(() => {
    if (propUser) {
      setUser(propUser);
      return;
    }

    // 1. Fetch currently logged-in user from Supabase
    const fetchUser = async () => {
      const {
        data: { user: authUser }
      } = await supabase.auth.getUser();
      if (authUser) {
        setUser(authUser);
      }
    };

    fetchUser();

    // 2. Listen for auth changes (login, logout, token refresh)
    const {
      data: { subscription }
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user || null);
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, [propUser]);

  // Extract name, email, and avatar url
  const fullName =
    user?.user_metadata?.full_name ||
    user?.user_metadata?.name ||
    user?.fullName ||
    (user?.email ? user.email.split('@')[0] : 'User');

  const email =
    user?.email ||
    user?.emailAddresses?.[0]?.emailAddress ||
    '';

  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    user?.imageUrl ||
    '';

  const initials =
    fullName
      .trim()
      .split(/\s+/)
      .map((part) => part[0])
      .slice(0, 2)
      .join('')
      .toUpperCase() || 'U';

  return (
    <div className='flex items-center gap-2'>
      <Avatar className={className}>
        <AvatarImage src={avatarUrl} alt={fullName} />
        <AvatarFallback className='rounded-lg'>{initials}</AvatarFallback>
      </Avatar>

      {showInfo && (
        <div className='grid flex-1 text-left text-sm leading-tight'>
          <span className='truncate font-semibold'>{fullName}</span>
          <span className='truncate text-xs text-muted-foreground'>{email}</span>
        </div>
      )}
    </div>
  );
}
