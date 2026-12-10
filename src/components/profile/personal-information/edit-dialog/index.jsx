'use client';

import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import AvatarUploadSection from './avatar-upload-section';
import PersonalDetailsFields from './personal-details-fields';

const personalInfoSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  email: z
    .string()
    .trim()
    .min(1, 'Email is required')
    .email('Please enter a valid email address'),
  phone: z.string().optional(),
  bio: z.string().optional(),
  avatarUrl: z.string().optional(),
});

export default function EditPersonalInfoDialog({
  isOpen,
  onOpenChange,
  initialData,
  onSave,
}) {
  const [avatarFileUrl, setAvatarFileUrl] = useState(null);

  const previewAvatarUrl =
    avatarFileUrl || initialData.avatarUrl || '';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(personalInfoSchema),
    defaultValues: {
      firstName: initialData.firstName || '',
      lastName: initialData.lastName || '',
      email: initialData.email || '',
      phone: initialData.phone || '',
      bio: initialData.bio || '',
      avatarUrl: initialData.avatarUrl || '',
    },
    mode: 'onTouched',
  });

  // Keep form in sync when initialData changes
  useEffect(() => {
    reset({
      firstName: initialData.firstName || '',
      lastName: initialData.lastName || '',
      email: initialData.email || '',
      phone: initialData.phone || '',
      bio: initialData.bio || '',
      avatarUrl: initialData.avatarUrl || '',
    });
  }, [initialData, reset]);

  const handleOpenChange = (open) => {
    if (!open) {
      setAvatarFileUrl(null);
    }
    onOpenChange(open);
  };

  const onSubmit = async (formData) => {
    const updatedFullName =
      `${formData.firstName.trim()} ${formData.lastName.trim()}`.trim();

    const updatedData = {
      ...initialData,
      avatarUrl: previewAvatarUrl,
      fullName: updatedFullName || initialData.fullName,
      firstName: formData.firstName.trim(),
      lastName: formData.lastName.trim(),
      email: formData.email.trim(),
      phone: formData.phone?.trim() ?? '',
      bio: formData.bio?.trim() ?? '',
    };

    try {
      await onSave(updatedData);
      toast.success('Profile updated successfully');
      handleOpenChange(false);
    } catch (err) {
      toast.error('Failed to update profile');
      console.error(err);
    }
  };

  const initialLetter = initialData.firstName?.trim()
    ? initialData.firstName.trim()[0].toUpperCase()
    : 'U';

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] w-full overflow-y-auto p-0 sm:max-w-xl">
        <div className="p-6 sm:p-7">
          <DialogHeader className="gap-1 sm:gap-1.5 pb-2">
            <DialogTitle className="text-xl font-semibold text-foreground">
              Edit Personal Information
            </DialogTitle>
            <DialogDescription className="text-xs sm:text-sm text-muted-foreground">
              Update your basic details to keep your StashCast profile current.
            </DialogDescription>
          </DialogHeader>

          <form
            onSubmit={handleSubmit(onSubmit)}
            className="mt-4 space-y-6"
            noValidate
          >
            <AvatarUploadSection
              previewAvatarUrl={previewAvatarUrl}
              fullName={initialData.fullName}
              fallbackLetter={initialLetter}
              onAvatarChange={setAvatarFileUrl}
            />

            <PersonalDetailsFields register={register} errors={errors} />

            {/* Footer Actions */}
            <div className="flex flex-col-reverse justify-end gap-2.5 pt-4 border-t border-border sm:flex-row">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => handleOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
