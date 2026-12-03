"use client";

import * as React from "react";
import { Sparkles, X } from "lucide-react";

interface AnnouncementBarProps {
  text: string;
}

export function AnnouncementBar({ text }: AnnouncementBarProps) {
  const [dismissed, setDismissed] = React.useState(false);

  if (dismissed || !text) return null;

  return (
    <div
      data-testid="announcement-bar"
      className="relative z-50 w-full border-b border-[#E2E8F0] bg-[#0F172A] px-4 py-2 text-center text-xs font-medium text-white"
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2 pr-6">
        <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#60A5FA]" />
        <span className="truncate">{text}</span>
      </div>

      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Tutup pengumuman"
        className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-white/60 transition-colors hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
