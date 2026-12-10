'use client';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { CameraIcon } from '@/components/profile/icons';
import { useRef } from 'react';

export default function AvatarUploadSection({
  previewAvatarUrl,
  fullName,
  fallbackLetter = 'U',
  onAvatarChange,
}) {
  const fileInputRef = useRef(null);

  const handleImageChange = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      onAvatarChange(url);
    }
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-foreground">
        Change Profile Picture
      </h3>

      <div className="flex items-center gap-4 sm:gap-6">
        <div className="relative">
          <Avatar className="size-20 shrink-0 sm:size-24 border border-border">
            <AvatarImage
              src={previewAvatarUrl}
              alt={fullName || 'Profile avatar'}
            />
            <AvatarFallback className="bg-primary/10 text-primary text-2xl font-medium">
              {fallbackLetter}
            </AvatarFallback>
          </Avatar>

          {/* Overlaid Camera Button */}
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="absolute right-0 bottom-0 flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
            aria-label="Upload profile picture"
          >
            <CameraIcon className="size-4" />
          </button>

          <input
            type="file"
            ref={fileInputRef}
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageChange}
            className="hidden"
            id="avatar-file-input"
          />
        </div>

        <div className="flex flex-col gap-1 text-xs sm:text-sm text-muted-foreground">
          <p className="font-normal">Upload a square image (200×200 px)</p>
          <p className="font-normal">in JPEG, PNG, or WebP format.</p>
        </div>
      </div>
    </div>
  );
}
