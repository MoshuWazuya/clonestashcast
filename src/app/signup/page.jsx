"use client"

import Link from "next/link"
import { SignupForm } from "@/components/auth/signup-form"

export default function SignupPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link href="/" className="flex items-center gap-2 self-center font-medium">
          <img
            src="/stashcast-logo.png"
            alt="StashCast Logo"
            className="size-8 object-contain"
          />
          <span className="text-xl font-bold tracking-tight">StashCast</span>
        </Link>
        <SignupForm />
      </div>
    </div>
    
  )
  
}
