import React from "react";
import { cn } from "cn";

export default function PageContainer({ children, className }) {
  return (
    <div className={cn("flex flex-1 flex-col p-4 md:p-6 gap-6", className)}>
      {children}
    </div>
  );
}
