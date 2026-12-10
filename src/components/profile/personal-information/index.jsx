'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardAction } from '@/components/ui/card';
import { PencilIcon } from '@/components/profile/icons';
import { cn } from '@/lib/utils';
import { useState, useEffect } from 'react';
import { supabase } from '@/supabaseClient';
import EditPersonalInfoDialog from './edit-dialog';
import InfoField from './info-field';

const defaultPersonalInfo = {
  avatarUrl: '',
  fullName: 'StashCast User',
  role: 'Store Manager',
  location: 'Main Branch',
  firstName: 'Store',
  lastName: 'Manager',
  email: 'manager@stashcast.com',
  phone: '',
  bio: 'Inventory & Forecasting Administrator for StashCast.',
};

export default function PersonalInformationSection({ className }) {
  const [profileData, setProfileData] = useState(defaultPersonalInfo);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  // Load user data from Supabase Auth on mount
  useEffect(() => {
    const fetchUser = async () => {
      try {
        const {
          data: { user },
        } = await supabase.auth.getUser();

        if (user) {
          const fullName =
            user.user_metadata?.full_name ||
            user.user_metadata?.name ||
            (user.email ? user.email.split('@')[0] : 'User');
          const nameParts = fullName.trim().split(/\s+/);

          setProfileData({
            avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
            fullName,
            firstName: user.user_metadata?.first_name || nameParts[0] || 'User',
            lastName: user.user_metadata?.last_name || nameParts.slice(1).join(' ') || '',
            email: user.email || '',
            phone: user.user_metadata?.phone || user.phone || '',
            bio: user.user_metadata?.bio || 'Inventory manager at StashCast.',
            role: user.user_metadata?.role || 'Store Manager',
            location: user.user_metadata?.location || 'HQ',
          });
        }
      } catch (e) {
        console.error('Error fetching user profile:', e);
      }
    };

    fetchUser();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session?.user) {
        const user = session.user;
        const fullName =
          user.user_metadata?.full_name ||
          user.user_metadata?.name ||
          (user.email ? user.email.split('@')[0] : 'User');
        const nameParts = fullName.trim().split(/\s+/);

        setProfileData({
          avatarUrl: user.user_metadata?.avatar_url || user.user_metadata?.picture || '',
          fullName,
          firstName: user.user_metadata?.first_name || nameParts[0] || 'User',
          lastName: user.user_metadata?.last_name || nameParts.slice(1).join(' ') || '',
          email: user.email || '',
          phone: user.user_metadata?.phone || user.phone || '',
          bio: user.user_metadata?.bio || 'Inventory manager at StashCast.',
          role: user.user_metadata?.role || 'Store Manager',
          location: user.user_metadata?.location || 'HQ',
        });
      }
    });

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  const handleSaveProfile = async (updated) => {
    setProfileData(updated);

    // Persist to Supabase Auth metadata
    try {
      await supabase.auth.updateUser({
        data: {
          full_name: updated.fullName,
          first_name: updated.firstName,
          last_name: updated.lastName,
          phone: updated.phone,
          bio: updated.bio,
          avatar_url: updated.avatarUrl,
        },
      });
    } catch (err) {
      console.warn('Note: Could not persist metadata to Supabase session:', err);
    }
  };

  const initialLetter = profileData.firstName?.trim()
    ? profileData.firstName.trim()[0].toUpperCase()
    : 'U';

  return (
    <>
      <Card className={cn('relative overflow-hidden border border-border/80 bg-card shadow-xs', className)}>
        {/* Top Header Row: Title & Edit Button */}
        <CardHeader className="flex flex-row items-center justify-between gap-4 pb-4 border-b border-border/50">
          <div>
            <CardTitle className="text-base font-semibold sm:text-lg text-foreground">
              Personal Information
            </CardTitle>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your essential profile information and personal details.
            </p>
          </div>
          <CardAction>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsDialogOpen(true)}
              className="gap-2 text-xs"
            >
              <PencilIcon className="size-3.5" />
              <span>Edit</span>
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          {/* Profile Pic & Basic Meta */}
          <div className="flex items-center gap-4 sm:gap-6">
            <Avatar className="size-16 shrink-0 sm:size-20 border border-border">
              <AvatarImage
                src={profileData.avatarUrl}
                alt={profileData.fullName || 'User profile'}
              />
              <AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold sm:text-2xl">
                {initialLetter}
              </AvatarFallback>
            </Avatar>

            <div className="flex flex-col gap-1">
              <h3 className="text-base font-semibold sm:text-lg text-foreground">
                {profileData.fullName}
              </h3>

              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground sm:text-sm">
                <span>{profileData.role}</span>
                {profileData.location && (
                  <>
                    <span className="inline-block h-3.5 w-px bg-border" />
                    <span>{profileData.location}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Foundation Details Grid */}
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 pt-2">
            <InfoField label="First Name" value={profileData.firstName} />
            <InfoField label="Last Name" value={profileData.lastName} />
            <InfoField label="Email Address" value={profileData.email} />
            <InfoField label="Phone" value={profileData.phone} />
          </div>

          {/* Bio Block */}
          <div className="pt-2 border-t border-border/40">
            <InfoField label="Bio" value={profileData.bio} />
          </div>
        </CardContent>
      </Card>

      {/* Edit Personal Information Dialog */}
      <EditPersonalInfoDialog
        isOpen={isDialogOpen}
        onOpenChange={setIsDialogOpen}
        initialData={profileData}
        onSave={handleSaveProfile}
      />
    </>
  );
}
