'use client';

import PageContainer from '@/components/layout/page-container';
import PersonalInformationSection from '@/components/profile/personal-information';
import DangerZone from '@/components/profile/danger';
import { supabase } from '@/supabaseClient';
import { useRouter } from 'next/navigation';
import { Toaster, toast } from 'sonner';

export default function ProfileView() {
  const router = useRouter();

  const handleLogoutAll = async () => {
    try {
      await supabase.auth.signOut({ scope: 'global' });
      toast.success('Signed out from all sessions');
      router.push('/login');
    } catch (err) {
      console.error('Logout error:', err);
      toast.error('Failed to log out');
    }
  };

  const handleDeleteAccount = async () => {
    if (
      window.confirm(
        'Are you sure you want to delete your StashCast account? This action is permanent and cannot be undone.'
      )
    ) {
      try {
        toast.info('Processing account deletion...');
        // Sign out user after deletion confirmation
        await supabase.auth.signOut();
        router.push('/signup');
      } catch (err) {
        console.error('Delete account error:', err);
        toast.error('Failed to process deletion request');
      }
    }
  };

  return (
    <PageContainer>
      <Toaster richColors position="top-right" />
      <div className="font-sans flex flex-1 flex-col gap-6 max-w-5xl mx-auto w-full">
        {/* Page Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Profile
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground mt-1">
            Manage your personal information and essential account settings.
          </p>
        </div>

        {/* Profile Settings Container matching template */}
        <div className="rounded-2xl border border-border bg-card/60 p-5 lg:p-7 shadow-xs backdrop-blur-xs">
          <h2 className="mb-5 text-lg font-semibold text-foreground lg:mb-6">
            Profile Settings
          </h2>
          <div className="space-y-6">
            <PersonalInformationSection />
            <DangerZone
              onLogout={handleLogoutAll}
              onDelete={handleDeleteAccount}
            />
          </div>
        </div>
      </div>
    </PageContainer>
  );
}

